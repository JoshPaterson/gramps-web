"""Records tagged "owner-only" are visible to the owner of their tree alone.

Not part of Gramps Web: server/owner_only/install.py of the fork adds this
module to the package and calls it from a few places. Private records are not
affected: each role sees them as upstream decides.

Hidden from everyone below Owner are the tagged records, citations of a hidden
source, notes that link to a hidden record, and every reference to any of
these in other records. `get_db_outside_request`, through which the server and
its background worker open every tree, asks `restriction` what to hide.
"""

import re

from flask import has_request_context
from flask_jwt_extended import get_jwt_identity
from gramps.gen.db.dbconst import CLASS_TO_KEY_MAP

from .auth import get_role, get_tree
from .auth.const import ROLE_ADMIN, ROLE_OWNER

TAG = "owneronly"
HANDLE = re.compile(r"[\w-]+")
# single handles that are None, not "", when empty
NONE_WHEN_EMPTY = {"father_handle", "mother_handle", "famc", "source_handle"}
BLOCKED = "Part of this record can only be seen and changed by the owner of the tree"


def is_tag_name(name):
    """Whether a tag is the owner-only tag, in any spelling: Owner only."""
    return re.sub(r"[\W_]+", "", name or "").lower() == TAG


def sees_all(tree, user_id):
    """Whether the user may see owner-only records of the tree."""
    try:
        role = get_role(str(user_id))
        if role >= ROLE_ADMIN:
            return True
        return role >= ROLE_OWNER and get_tree(str(user_id)) in (tree, None)
    except ValueError:
        return False


class Hidden(frozenset):
    """Handles of hidden records, with those of the tag itself in `tags`."""

    tags = frozenset()


def restriction(db, tree, user_id):
    """The records to hide from the user, empty for the owner."""
    if sees_all(tree, user_id):
        return Hidden()
    tags = frozenset(tag.handle for tag in db.iter_tags() if is_tag_name(tag.name))
    found = set()
    todo = [handle for tag in tags for _, handle in db.find_backlink_handles(tag)]
    while todo:
        handle = todo.pop()
        if handle in found:
            continue
        if not HANDLE.fullmatch(handle):
            raise ValueError(f"Unexpected handle {handle!r}")
        found.add(handle)
        # citations of a source, and notes with a link to the record
        for kind, other in db.find_backlink_handles(handle, ["Citation", "Note"]):
            if kind == "Note" or db.get_raw_citation_data(other)["source_handle"] == handle:
                todo.append(other)
    hidden = Hidden(found)
    hidden.tags = tags
    return hidden


def cache_key(tree):
    """Part of the cache key of responses: they differ for the owner."""
    return "o" if has_request_context() and sees_all(tree, get_jwt_identity()) else "m"


def mentions(value, hidden):
    """Whether raw data refers to a hidden record."""
    if isinstance(value, dict):
        return any(mentions(v, hidden) for k, v in value.items() if k != "_object")
    if isinstance(value, (list, tuple)):
        return any(mentions(v, hidden) for v in value)
    return isinstance(value, str) and value in hidden


def strip(data, hidden):
    """A copy of a visible record's raw data without references to hidden ones."""
    clean = _strip(data, hidden)
    if data.get("_class") == "Person":
        refs = [ref.get("ref") not in hidden for ref in data["event_ref_list"]]
        for key in ("birth_ref_index", "death_ref_index"):
            index = data.get(key, -1)
            if 0 <= index < len(refs):
                clean[key] = sum(refs[:index]) if refs[index] else -1
    return clean


def _strip(value, hidden):
    if isinstance(value, dict):
        result = {}
        for key, item in value.items():
            if key == "_object":
                continue
            if isinstance(item, str) and item in hidden:
                item = None if key in NONE_WHEN_EMPTY else ""
            result[key] = _strip(item, hidden)
        return result
    if isinstance(value, (list, tuple)):
        return [
            _strip(item, hidden)
            for item in value
            if not (isinstance(item, str) and item in hidden)
            and not (isinstance(item, dict) and item.get("ref") in hidden)
        ]
    return value


def hidden_of(db):
    """The records hidden in a database handle."""
    policy = getattr(db, "policy", None)
    return policy.hidden if policy else Hidden()


def hidden_in_tree(tree, view_private, user_id):
    """The records of the tree that are hidden from the user."""
    from .api.util import close_db, get_db_outside_request

    db = get_db_outside_request(
        tree=tree, view_private=view_private, readonly=True, user_id=user_id
    )
    try:
        return hidden_of(db)
    finally:
        close_db(db)


def sql_condition(hidden, column="handle"):
    """SQL condition that is true for rows that are not hidden.

    The handles are written into the statement, as there can be more than a
    database allows variables; `restriction` checked their characters.
    """
    if not hidden:
        return "1 = 1"
    handles = ", ".join(f"'{handle}'" for handle in sorted(hidden))
    return f"{column} NOT IN ({handles})"


class RestrictedUndo:
    """The change history without hidden records. `partial` is set once it left
    something out.

    A list of transactions without their data can still name the class and
    handle of a hidden record that was deleted later: only its data has the tag.
    """

    def __init__(self, db, hidden):
        self._db = db
        self._undodb = getattr(db, "undodb", None)
        self._hidden = hidden
        self.partial = False

    def _state(self, state):
        # goes into the ETag, which must differ from the owner's
        return f"{state[0]} restricted", state[1]

    def _secret(self, data):
        """Whether old or new data is that of a hidden record, now or before."""
        return isinstance(data, dict) and (
            bool(self._hidden.tags.intersection(data.get("tag_list") or ()))
            or (data.get("_class") == "Citation" and data.get("source_handle") in self._hidden)
            or (data.get("_class") == "Note" and self._links_to_hidden(data))
        )

    def _links_to_hidden(self, note):
        from .api.access.sanitize import note_links

        for class_name, key, value in note_links(note):
            if key == "gramps_id" and class_name in CLASS_TO_KEY_MAP:
                target = self._db._get_raw_from_id_data(CLASS_TO_KEY_MAP[class_name], value)
                value = target and target["handle"]
            if value in self._hidden:
                return True
        return False

    def _changes(self, changes):
        # a reference to the tag marks a record even if it was deleted since
        tagged = {c["obj_handle"] for c in changes if c["ref_handle"] in self._hidden.tags}
        result = []
        for change in changes:
            old, new = change.get("old_data"), change.get("new_data")
            if (
                change["obj_handle"] in self._hidden
                or change["obj_handle"] in tagged
                or change["ref_handle"] in self._hidden
                or self._secret(old)
                or self._secret(new)
            ):
                self.partial = True
                continue
            for key, data in (("old_data", old), ("new_data", new)):
                if data and mentions(data, self._hidden):
                    self.partial = True
                    change = {**change, key: strip(data, self._hidden)}
            result.append(change)
        return result

    def _transaction(self, transaction):
        if transaction is None:
            return None
        changes = self._changes(transaction["changes"])
        result = {**transaction, "changes": changes}
        if transaction["changes"] and not changes:
            # it can name the record
            result["description"] = ""
        return result

    def get_user_ids(self):
        return self._undodb.get_user_ids()

    def get_transactions_state(self, **kwargs):
        return self._state(self._undodb.get_transactions_state(**kwargs))

    def get_transactions(self, **kwargs):
        transactions, count = self._undodb.get_transactions(**kwargs)
        return [self._transaction(t) for t in transactions], count

    def get_transaction(self, *, old_data, new_data, **kwargs):
        transaction = self._undodb.get_transaction(old_data=True, new_data=True, **kwargs)
        transaction = self._transaction(transaction)
        if transaction:
            transaction["changes"] = _without_data(transaction["changes"], old_data, new_data)
        return transaction

    def get_object_changes_state(self, **kwargs):
        if kwargs["obj_handle"] in self._hidden:
            return self._state((None, 0))
        return self._state(self._undodb.get_object_changes_state(**kwargs))

    def get_object_changes(self, *, old_data, new_data, **kwargs):
        if kwargs["obj_handle"] in self._hidden:
            return [], 0
        changes, count = self._undodb.get_object_changes(old_data=True, new_data=True, **kwargs)
        return _without_data(self._changes(changes), old_data, new_data), count


def _without_data(changes, old_data, new_data):
    dropped = {key for key, keep in (("old_data", old_data), ("new_data", new_data)) if not keep}
    return [{k: v for k, v in change.items() if k not in dropped} for change in changes]


def guard_writes(db, hidden):
    """Keep someone who does not see everything from changing or deleting a
    hidden record, a record that refers to one, or the tag.

    They have the record without its hidden parts, so saving it would lose them.
    """
    if not hidden.tags:
        return db
    commit, remove = db._commit_base, db._do_remove

    def check(obj_key, handle):
        if handle in hidden or handle in hidden.tags:
            blocked = True
        else:
            data = db._get_raw_data(obj_key, handle)
            blocked = data is not None and mentions(data, hidden)
        if blocked:
            from .api.util import abort_with_message

            abort_with_message(403, BLOCKED)

    def guarded_commit(obj, obj_key, *args, **kwargs):
        check(obj_key, obj.handle)
        return commit(obj, obj_key, *args, **kwargs)

    def guarded_remove(handle, transaction, obj_key):
        check(obj_key, handle)
        return remove(handle, transaction, obj_key)

    db._commit_base, db._do_remove = guarded_commit, guarded_remove
    return db

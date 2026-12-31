"""Make Gramps Web API hide records tagged "owner-only" from all but the owner.

Run while building the image: python3 install.py STATIC_FOLDER
Adds owner_only.py to the installed gramps_webapi package and edits the files
below. Every edit must fit exactly, so an upstream release that changed one of
these places fails the build instead of showing the records. At last it writes
STATIC_FOLDER/owner-only.txt, by which the sync knows that the server hides
them.

Also makes the search for the route between two blood relatives go back 30
generations instead of 15, for the relationship diagram and chart, and serves
the drawing of everyone in the tree. Those are part of this script because the
image build runs only this one.
"""

import shutil
import subprocess
import sys
from importlib.util import find_spec
from pathlib import Path

HERE = Path(__file__).resolve().parent
MARKER = "owner-only tag: owner only"
MODULES = ["owner_only.py", "everyone.py"]

INTERNAL = "tree=tree, view_private=True, readonly=True, user_id=user_id\n"
INTERNAL_NEW = INTERNAL.replace("\n", ", internal=True\n")

SHORTEST = '''def _shortest_connection(
    graph: FamilyLinkGraph,
    start: PersonHandle,
    end: PersonHandle,
    links: frozenset[LinkType],
    blood_only: bool,
) -> list[Path]:
    """
    Return the shortest path between two people whatever its length, in a list,
    or an empty list if there is none.

    Each person is visited once, or for blood relatives once going up and once
    going down, so the search never reads more than the tree.
    """
    layer: list[_PathNode] = [(start, None, None, 0)]
    seen = {(start, False)}
    while layer:
        graph.read(node[0] for node in layer)
        next_layer: list[_PathNode] = []
        for node in layer:
            down = blood_only and _going_down(node)
            for other, link in graph.neighbors(node[0], links, blood_only):
                if down and link != LinkType.CHILD:
                    continue
                new_node: _PathNode = (other, link, node, node[3] + 1)
                if other == end:
                    return [_to_path(new_node)]
                key = (other, blood_only and _going_down(new_node))
                if key not in seen:
                    seen.add(key)
                    next_layer.append(new_node)
        layer = next_layer
    return []


'''

# file: [(text, replacement)], each text exactly once in the file
EDITS = {
    # the shortest route of any length when there is none within the limit
    "future_gramps/relationship_path.py": [
        ("def find_connections(\n", SHORTEST + "def find_connections(\n"),
        ("    blood_only: bool = False,\n) -> list[Path]:\n", "    blood_only: bool = False,\n    or_longer: bool = False,\n) -> list[Path]:\n"),
        (
            "                       two people share ancestry along the path.\n",
            "                       two people share ancestry along the path.\n    :param or_longer: If no path is within ``max_depth``, find the shortest\n                      one, however long it is.\n",
        ),
        (
            "    if to_end.within(start, max_depth) is None:\n        return []\n",
            "    if to_end.within(start, max_depth) is None:\n        return longer()\n",
        ),
        (
            "    # The distance to the end, so that people who cannot reach it within\n",
            "\n    def longer() -> list[Path]:\n        if not or_longer:\n            return []\n        return _shortest_connection(graph, start, end, links, blood_only)\n\n    # The distance to the end, so that people who cannot reach it within\n",
        ),
        ("        layer = next_layer\n    return results\n", "        layer = next_layer\n    return results or longer()\n"),
    ],
    "api/resources/relations.py": [
        (
            "    blood_only = fields.Boolean(\n",
            '    or_longer = fields.Boolean(\n        load_default=False,\n        metadata={\n            "description": "Return the shortest path of any length if none is within the depth (default false)."\n        },\n    )\n    blood_only = fields.Boolean(\n',
        ),
        ('            blood_only=args["blood_only"],\n', '            blood_only=args["blood_only"],\n            or_longer=args["or_longer"],\n'),
    ],
    # the chart, too
    "api/resources/filters.py": [
        (
            "            max_results=1,\n            blood_only=blood_only,\n        )\n        if not shortest:\n            return\n        paths = find_connections(\n",
            "            max_results=1,\n            blood_only=blood_only,\n            or_longer=True,\n        )\n        if not shortest:\n            return\n        near = len(shortest[0]) - 1 <= (MAX_DEPTH if blood_only else DEFAULT_MAX_DEPTH)\n        paths = shortest if not near else find_connections(\n",
        ),
    ],
    # the drawing of everyone, see everyone.py
    "api/__init__.py": [
        (
            "\n# Verify\nregister_endpt(\n",
            "\n# Drawing of everyone\nfrom ..everyone import EveryoneResource\n\nregister_endpt(EveryoneResource, \"/everyone/\", \"everyone\")\n\n# Verify\nregister_endpt(\n",
        ),
    ],
    "api/access/policy.py": [
        ("    view_private: bool\n\n", "    view_private: bool\n    # handles hidden whatever their privacy, see owner_only.py\n    hidden: frozenset = frozenset()\n\n"),
        ("        return self.view_private\n", "        return self.view_private and not self.hidden\n"),
        (
            '        return self.view_private or not data.get("private")\n',
            '        if data.get("handle") in self.hidden:\n            return False\n        return self.view_private or not data.get("private")\n',
        ),
        (
            '        if self.view_private:\n            return "1 = 1"\n        return "private = 0"\n',
            '        private = "1 = 1" if self.view_private else "private = 0"\n        return f"{private} AND {owner_only.sql_condition(self.hidden)}"\n',
        ),
        ("        return str(int(self.view_private))\n", '        return f"{int(self.view_private)}{sorted(self.hidden)}"\n'),
        ("from ...auth.const import", "from ... import owner_only\nfrom ...auth.const import"),
    ],
    # keep private parts of records for those who may see private records
    "api/access/sanitize.py": [
        (
            "def sanitize(data: RawData, is_visible: IsVisible) -> RawData:\n",
            "def sanitize(\n    data: RawData, is_visible: IsVisible, view_private: bool = False\n) -> RawData:\n",
        ),
        ("    clean = _clean_object(data, is_visible)\n", "    clean = _clean_object(data, is_visible, view_private)\n"),
        ("        _sanitize_person(data, clean, is_visible)\n", "        _sanitize_person(data, clean, is_visible, view_private)\n"),
        ("def _clean(value: JsonValue, is_visible: IsVisible) ->", "def _clean(value: JsonValue, is_visible: IsVisible, view_private: bool) ->"),
        ("        return _clean_object(value, is_visible)\n", "        return _clean_object(value, is_visible, view_private)\n"),
        ("        return _clean_list(value, is_visible)\n", "        return _clean_list(value, is_visible, view_private)\n"),
        ("def _clean_object(value: JsonObject, is_visible: IsVisible) ->", "def _clean_object(\n    value: JsonObject, is_visible: IsVisible, view_private: bool\n) ->"),
        ("        result[key] = _clean(item, is_visible)\n", "        result[key] = _clean(item, is_visible, view_private)\n"),
        ("def _clean_list(value: list[JsonValue], is_visible: IsVisible) ->", "def _clean_list(\n    value: list[JsonValue], is_visible: IsVisible, view_private: bool\n) ->"),
        ('            if item.get("private"):\n', '            if item.get("private") and not view_private:\n'),
        ("        result.append(_clean(item, is_visible))\n", "        result.append(_clean(item, is_visible, view_private))\n"),
        (
            "def _sanitize_person(data: RawData, clean: RawData, is_visible: IsVisible) ->",
            "def _sanitize_person(\n    data: RawData, clean: RawData, is_visible: IsVisible, view_private: bool\n) ->",
        ),
        ('    if as_object(data["primary_name"]).get("private"):\n', '    if as_object(data["primary_name"]).get("private") and not view_private:\n'),
        ('        not ref.get("private") and is_visible(', '        (view_private or not ref.get("private")) and is_visible('),
    ],
    "api/access/db.py": [
        ("from ...future_gramps.raw_data_many", "from ... import owner_only\nfrom ...future_gramps.raw_data_many"),
        (
            '        self.db_name = getattr(db, "db_name", "")\n',
            '        self.db_name = getattr(db, "db_name", "")\n        if policy.view_private:\n            self.undodb = owner_only.RestrictedUndo(db, policy.hidden)\n',
        ),
        # some reports ask for sorted handles, which upstream refuses here
        (
            "        if sort_handles:\n            # the base",
            "        if sort_handles and not self.__policy.view_private:\n            # the base",
        ),
        (
            '        get_handles = self.__db.method("get_%s_handles", TABLES[class_name])\n        return [handle for handle in get_handles() if handle in visible]\n',
            '        get_handles = self.__db.method("get_%s_handles", TABLES[class_name])\n        order = {"sort_handles": True, "locale": locale} if sort_handles else {}\n        return [handle for handle in get_handles(**order) if handle in visible]\n',
        ),
        ("        clean = sanitize(data, self.is_visible)\n", "        clean = sanitize(data, self.is_visible, self.__policy.view_private)\n"),
        ('        if class_name == "Person":\n            person_handle =', '        if class_name == "Person" and not self.__policy.view_private:\n            person_handle ='),
        ("            sanitize(data, record)\n", "            sanitize(data, record, self.__policy.view_private)\n"),
        (
            '                self.__check_visible_many(target, handles)\n        if class_name == "Person":\n'.replace("    " * 4 + "self", "    " * 3 + "self"),
            '            self.__check_visible_many(target, handles)\n        if class_name == "Person" and not self.__policy.view_private:\n',
        ),
        (
            '        if class_name == "Person":\n            self.__load_child_refs()\n',
            '        if class_name == "Person" and not self.__policy.view_private:\n            self.__load_child_refs()\n',
        ),
        ('            if name.get("private"):\n', '            if name.get("private") and not self.__policy.view_private:\n'),
    ],
    "api/util.py": [
        ("from ..auth.const import PERM_VIEW_PRIVATE\n", "from .. import owner_only\nfrom ..auth.const import PERM_VIEW_PRIVATE\n"),
        (
            "    tree: str, view_private: bool, readonly: bool, user_id: str\n) -> DbReadBase:\n",
            "    tree: str,\n    view_private: bool,\n    readonly: bool,\n    user_id: str,\n    internal: bool = False,\n) -> DbReadBase:\n",
        ),
        (
            "    If `readonly` is false, locks the database during the request.\n    \"\"\"\n    dbmgr =",
            "    If `readonly` is false, locks the database during the request.\n\n    `internal` is for work whose result the user doesn't see, such as updating\n    the search index: it gets owner-only records, too.\n    \"\"\"\n    dbmgr =",
        ),
        (
            "    if not view_private:\n        if not readonly:\n            # write access to a restricted DB is impossible & forbidden!\n            abort_with_message(\n                HTTPStatus.FORBIDDEN, \"Cannot write to a restricted database\"\n            )\n        # if we're",
            "    if internal and readonly:\n        return dbstate.db\n    try:\n        hidden = owner_only.restriction(dbstate.db, tree, user_id)\n    except Exception:\n        close_db(dbstate.db)\n        raise\n    if not view_private:\n        if not readonly:\n            # write access to a restricted DB is impossible & forbidden!\n            abort_with_message(\n                HTTPStatus.FORBIDDEN, \"Cannot write to a restricted database\"\n            )\n        # if we're",
        ),
        (
            "        return RestrictedDb(dbstate.db, AccessPolicy(view_private=False))\n    return dbstate.db\n",
            "        return RestrictedDb(\n            dbstate.db, AccessPolicy(view_private=False, hidden=hidden)\n        )\n    if not readonly:\n        return owner_only.guard_writes(dbstate.db, hidden)\n    if hidden or hidden.tags:\n        return RestrictedDb(dbstate.db, AccessPolicy(view_private=True, hidden=hidden))\n    return dbstate.db\n",
        ),
        (
            "        readonly=True,\n        user_id=user_id,\n    )\n    try:\n        usage_people",
            "        readonly=True,\n        user_id=user_id,\n        internal=True,\n    )\n    try:\n        usage_people",
        ),
    ],
    "api/media.py": [
        (
            INTERNAL + "    )\n    try:\n        media_handler = get_media_handler(db_handle, tree=tree)\n        usage_media",
            INTERNAL_NEW + "    )\n    try:\n        media_handler = get_media_handler(db_handle, tree=tree)\n        usage_media",
        ),
    ],
    "api/tasks.py": [
        (INTERNAL + "    )\n    try:\n        " + call, INTERNAL_NEW + "    )\n    try:\n        " + call)
        for call in (
            "indexer.reindex_full(",
            "indexer.reindex_incremental(",
            "_index_objects(",
        )
    ],
    "api/cache.py": [
        ("from gramps_webapi.auth import get_all_user_details\n", "from gramps_webapi import owner_only\nfrom gramps_webapi.auth import get_all_user_details\n"),
        (
            "    db_timestamp = get_db_last_change_timestamp(tree_id)\n    if db_timestamp is None:\n        raise",
            "    permission_hash += owner_only.cache_key(tree_id)\n    db_timestamp = get_db_last_change_timestamp(tree_id)\n    if db_timestamp is None:\n        raise",
        ),
    ],
    "api/resources/anniversaries.py": [
        ("from ...auth.const import", "from ... import owner_only\nfrom ...auth.const import"),
        ("            view_private,\n            args,\n", "            [view_private, owner_only.sees_all(tree_id, user.id)],\n            args,\n"),
    ],
    "api/resources/history.py": [
        ("from ...auth import get_all_user_details\n", "from ... import owner_only\nfrom ...auth import get_all_user_details\n"),
        (
            "        # Convert transaction to the format expected by reverse_transaction\n",
            "        if getattr(undodb, \"partial\", False):\n            abort_with_message(403, owner_only.BLOCKED)\n\n        # Convert transaction to the format expected by reverse_transaction\n",
        ),
    ],
    "api/resources/metadata.py": [
        ("from ...auth.const import", "from ... import owner_only\nfrom ...auth.const import"),
        (
            "            include_private=has_permissions({PERM_VIEW_PRIVATE})\n",
            "            include_private=has_permissions({PERM_VIEW_PRIVATE}),\n            hidden=owner_only.hidden_of(db_handle),\n",
        ),
    ],
    "api/resources/search.py": [
        ("from ...auth.const import", "from ... import owner_only\nfrom ...auth.const import"),
        (
            "            include_private=has_permissions([PERM_VIEW_PRIVATE]),\n",
            "            include_private=has_permissions([PERM_VIEW_PRIVATE]),\n            hidden=owner_only.hidden_of(self.db_handle),\n",
        ),
    ],
    "api/llm/tools.py": [
        ("from ..util import get_db_outside_request", "from ... import owner_only\nfrom ..util import get_db_outside_request"),
        (
            "            include_private=ctx.deps.include_private,\n            object_types=object_types,\n",
            "            include_private=ctx.deps.include_private,\n            hidden=owner_only.hidden_in_tree(\n                ctx.deps.tree, ctx.deps.include_private, ctx.deps.user_id\n            ),\n            object_types=object_types,\n",
        ),
    ],
    "api/search/indexer.py": [
        ("    def count(self, include_private: bool) -> int:\n", "    def count(self, include_private: bool, hidden: frozenset = frozenset()) -> int:\n"),
        (
            "            self.tree, include_private=include_private, count_only=True\n",
            "            self.tree,\n            include_private=include_private,\n            hidden=hidden,\n            count_only=True,\n",
        ),
        ("        locale: GrampsLocale | None = None,\n    ):\n", "        locale: GrampsLocale | None = None,\n        hidden: frozenset = frozenset(),\n    ):\n"),
        ('            "include_private": include_private,\n', '            "include_private": include_private,\n            "hidden": hidden,\n'),
    ],
    "api/search/query.py": [
        ("from .text import tokenize\n", "from ...owner_only import sql_condition\nfrom .text import tokenize\n"),
        (
            "    offset: int = 0,\n    count_only: bool = False,\n) -> tuple[TextClause, dict[str, Any]]:\n    \"\"\"Return the statement and parameters of a search.\n",
            "    offset: int = 0,\n    count_only: bool = False,\n    hidden: frozenset = frozenset(),\n) -> tuple[TextClause, dict[str, Any]]:\n    \"\"\"Return the statement and parameters of a search.\n",
        ),
        (
            "    offset: int = 0,\n    count_only: bool = False,\n) -> tuple[TextClause, dict[str, Any]]:\n    \"\"\"Return the statement and parameters listing",
            "    offset: int = 0,\n    count_only: bool = False,\n    hidden: frozenset = frozenset(),\n) -> tuple[TextClause, dict[str, Any]]:\n    \"\"\"Return the statement and parameters listing",
        ),
        (
            '            AND {visible("p")}\n',
            '            AND {visible("p")} AND {sql_condition(hidden, "p.handle")}\n',
        ),
        (
            '                AND {visible("fo")}\n',
            '                AND {visible("fo")} AND {sql_condition(hidden, "fo.handle")}\n',
        ),
        (
            '        AND {visible("o")}{filters}"""\n',
            '        AND {visible("o")} AND {sql_condition(hidden, "o.handle")}{filters}"""\n',
        ),
        (
            '    where += _filters(params, object_types, change_op, change_value)\n',
            '    where += f" AND {sql_condition(hidden, \'o.handle\')}"\n    where += _filters(params, object_types, change_op, change_value)\n',
        ),
    ],
}


def install(package):
    """Edit the package folder, all or nothing."""
    results = {}
    for name, edits in EDITS.items():
        text = (package / name).read_text(encoding="utf-8")
        for old, new in edits:
            if text.count(old) != 1:
                sys.exit(f"owner-only: {name} has {text.count(old)} times:\n{old}")
            text = text.replace(old, new)
        results[name] = text
    for name, text in results.items():
        (package / name).write_text(text, encoding="utf-8")
    for name in MODULES:
        shutil.copy(HERE / name, package / name)


if __name__ == "__main__":
    folder = Path(find_spec("gramps_webapi").submodule_search_locations[0])
    install(folder)
    for name in [*EDITS, *MODULES]:
        compile((folder / name).read_bytes(), name, "exec")
    subprocess.run([sys.executable, "-c", "import gramps_webapi.app"], check=True, cwd="/")
    Path(sys.argv[1], "owner-only.txt").write_text(MARKER + "\n", encoding="utf-8")
    print(MARKER)

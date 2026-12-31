"""The drawing of everyone in a tree, for the chart of that name.

Not part of Gramps Web: server/owner_only/install.py of the fork adds this
module to the package. The drawing is computed outside of Gramps Web and put
into EVERYONE_DIR as <tree ID>.json. It is the same for everyone, but names and
years that a user may not see are left out, so that a dot stays without saying
who it is.
"""

import json
import os
from pathlib import Path

from flask import Response

from .api.access.db import RestrictedDb
from .api.resources import ProtectedResource
from .api.util import abort_with_message, get_db_handle, get_tree_from_jwt_or_fail

FOLDER = Path(os.getenv("EVERYONE_DIR", "/app/cache/everyone"))


def redact(person, visible):
    """Return a person of the drawing without what the user may not see.

    `visible` has the Gramps IDs of the people the user may see, each with
    whether they have a birth and a death the user may see.
    """
    if person[0] not in visible:
        # keep what the drawing needs: generation, branch and the step inward
        return ["", "", None, None, *person[4:8], None, "", ""]
    birth, death = visible[person[0]]
    recorded = person[2] is not None or isinstance(person[9], int)
    if recorded and not birth:
        person = [*person[:2], None, *person[3:8], None, "", *person[10:]]
    if person[3] is not None and not death:
        person = [*person[:3], None, *person[4:11]]
    return person


class EveryoneResource(ProtectedResource):
    """The drawing of everyone in the tree."""

    def get(self):
        """Return the drawing."""
        path = FOLDER / f"{get_tree_from_jwt_or_fail()}.json"
        if path.parent != FOLDER or not path.is_file():
            abort_with_message(404, "It has not been drawn for this tree yet.")
        # people are looked up for everyone, since some in the drawing may not
        # be on this server
        db_handle = get_db_handle()
        sees_all = not isinstance(db_handle, RestrictedDb)
        visible = {
            person.gramps_id: (
                sees_all or person.get_birth_ref() is not None,
                sees_all or person.get_death_ref() is not None,
            )
            for person in db_handle.iter_people()
        }
        data = json.loads(path.read_text(encoding="utf-8"))
        data["people"] = [redact(p, visible) for p in data["people"]]
        return Response(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            mimetype="application/json",
            headers={"Cache-Control": "private, no-cache"},
        )

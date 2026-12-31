# Drawing of everyone in the tree

The "Everyone" chart shows a drawing with one dot per person. It is computed
here, outside of Gramps Web, and served by `server/owner_only/everyone.py`.

`watch.sh`, the container's command, looks at the tree's SQLite database every
minute. When the tree has changed and then been left alone for five minutes, as
after a sync, it runs `rebuild.sh` and replaces the drawing. If that fails, the
last drawing stays. People keep their place from one drawing to the next.

The container needs no network and no ports:

| Setting | Meaning                                                   |
| ------- | --------------------------------------------------------- |
| `DB`    | The tree's `sqlite.db`, mounted read-only                 |
| `DATA`  | A writable folder, `EVERYONE_DIR` of Gramps Web           |
| `TREE`  | The ID of the tree. The drawing is `<DATA>/<TREE>.json`   |
| `QUIET` | Seconds without a change before drawing, 300 unless given |

`DATA` holds what belongs to one family and must never be committed:

- `settings.json`: the person in the `center`, by Gramps ID; the names of the
  four `branches`, those of the center's father's father, father's mother,
  mother's father and mother's mother; `kin`, smaller branches as pairs of the
  Gramps ID they start at and a name; `children_take_color_of`, those of them
  whose children get their color, except for `keep_own_color`; and
  `left_partner` and `right_partner`, who stands on which side of a couple.
- `state`: the last drawing, from which the next one starts. There is no way
  yet to start without one.

Records tagged `owner-only` or `not-for-web` are left out of the drawing.

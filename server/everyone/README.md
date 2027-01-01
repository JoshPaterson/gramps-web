# Drawing of everyone in the tree

The "Everyone" chart shows a drawing with one dot per person. It is computed
here, outside of Gramps Web, and served by `server/owner_only/everyone.py`.

`watch.sh`, the container's command, looks at the tree's SQLite database every
minute. When the tree has changed and then been left alone for five minutes, as
after a sync, it runs `rebuild.sh` and replaces the drawing. If that fails, the
last drawing stays. People stay close to their place from one drawing to the
next.

`scripts/relax.cpp` spreads the tree out: it turns and stretches whole limbs at
once and never lets two lines cross that didn't before. New people first get a
free spot beside their relatives. Then the whole tree makes room for them, which
takes about five minutes: everyone may move, but lines pull back to the length
they were first drawn with and limbs to their last angle, and a larger tree
covers more ground, so that the drawing doesn't get denser or wander off. When
nobody is new, nobody moves. A limb that ends up across another line, or across
the space between two partners, is put back where it fits best. `state/shape`
records how a drawing was spread. When a new version of `rebuild.sh` spreads
trees another way, `watch.sh` draws every tree again at once, starting from the
last drawing.

The container needs no network and no ports:

| Setting | Meaning                                                               |
| ------- | --------------------------------------------------------------------- |
| `DB`    | Gramps's `grampsdb` folder, or the `sqlite.db` of one tree, read-only |
| `DATA`  | A writable folder, `EVERYONE_DIR` of Gramps Web                       |
| `TREE`  | The IDs of the trees to draw, separated by spaces                     |
| `QUIET` | Seconds without a change before drawing, 300 unless given             |

The drawing of a tree is `<DATA>/<tree ID>.json`. The folder `<DATA>/<tree ID>`
holds what belongs to one family and must never be committed:

- `settings.json`: the person in the `center`, by Gramps ID; `also_center`, half
  brothers and sisters who share the middle; the names of the four `branches`,
  those of the center's father's father, father's mother, mother's father and
  mother's mother; `kin`, up to three other branches as pairs of the Gramps ID
  they start at and a name, with `1` after the name for a label as large as
  those of the four; `children_take_color_of`, those of them whose children get
  their color, except for `keep_own_color`; and `left_partner` and
  `right_partner`, who stands on which side of a couple.
- `state`: the last drawing, from which the next one starts. Without it the tree
  is drawn from nothing, by `scripts/grow.cpp`, and then spread. Keep it
  afterwards, or everyone moves.

Records tagged `owner-only` or `not-for-web` are left out of the drawing.

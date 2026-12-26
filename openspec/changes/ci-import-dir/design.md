# Design

## Context

A fresh named volume takes the owner of the directory in the image; without the directory it belongs to root. The runtime parts of `Dockerfile` and `Dockerfile.ci` were compared by hand on c74e63f34: besides the missing directory, the only difference is the source of the jar, which is intended.

## Decisions

- Add `/data/imports` to the existing `mkdir -p` and `chown` lines of `Dockerfile.ci`, and one sentence to its header comment: the runtime part must stay the same as in `Dockerfile`, except for where the jar comes from (D1, D6).
- Add the matching sentence about `Dockerfile.ci`, with the same exception, as a comment directly above the runtime `FROM` line of `Dockerfile`, away from the lines PR #1167 edits (D6).
- Option not done: a script that compares the runtime parts of the two files (D2).
- No new dependency, no Flyway migration.

## Proof

In `backend/`: `./gradlew bootJar -x test`. Then one scratch folder outside the repo gets that boot jar alone in `build/libs/` (no `-plain.jar` for the `COPY`), the new `Dockerfile.ci`, the old one from `c74e63f34:backend/Dockerfile.ci` (not `origin/main`, which may have the fix by then), and for each of the two a copy of `Dockerfile.ci.dockerignore` named `<name>.dockerignore`. Both images are built from that folder, each with an own tag. A container of that image, with a fresh empty named volume of its own on `/data/imports`, runs as `teachdash` and can write there. The same with the old image and another fresh volume fails with a permission error. Afterwards only the image tags, containers and volumes made for this are removed, by name; no other volume, and the running stack is not touched.

After the merge (not provable before it): the next run of `main` passes `web-import/R1-S20` in all three projects (D4).

## Risks / Trade-offs

- [The two Dockerfiles can drift again] → a comment in both files (D6); no automatic check (D2).
- [PR #1167 edits the same lines] → identical lines merge without a conflict (D5).

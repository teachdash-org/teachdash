# Design

## Context

A fresh named volume takes the owner of the directory in the image; without the directory it belongs to root. The runtime parts of `Dockerfile` and `Dockerfile.ci` were compared by hand on c74e63f34: besides the missing directory, the only difference is the source of the jar, which is intended.

## Decisions

- Add `/data/imports` to the existing `mkdir -p` and `chown` lines of `Dockerfile.ci`, and one sentence to its header comment: the runtime part must stay the same as in `Dockerfile` (D1).
- Option not done: a script that compares the runtime parts of the two files (D2).
- No new dependency, no Flyway migration.

## Proof

In `backend/`: `./gradlew bootJar -x test`, then `docker build -f Dockerfile.ci` with an own tag. A container of that image, with a fresh empty named volume of its own on `/data/imports`, runs as `teachdash` and can write there. The same with an image built from the `Dockerfile.ci` of `origin/main` and another fresh volume fails with a permission error. Afterwards only the image tags, containers and volumes made for this are removed, by name; no other volume, and the running stack is not touched.

After the merge (not provable before it): the next run of `main` passes `web-import/R1-S20` in all three projects (D4).

## Risks / Trade-offs

- [The two Dockerfiles can drift again] → the header comment; no automatic check (D2).
- [PR #1167 edits the same lines] → identical lines merge without a conflict (D5).

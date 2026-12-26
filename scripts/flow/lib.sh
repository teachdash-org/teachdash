# shellcheck shell=bash
# Shared helpers for the flow scripts. Sourced, not executed.

# shellcheck disable=SC2034
MARKER='<!-- flow -->'
# The red proof a tests-gate reviewer report must carry (see gate-check).
# shellcheck disable=SC2034
RED_RE='^([0-9]+) failing, all new$'

die() {
  printf '%s: %s\n' "$(basename "$0")" "$*" >&2
  exit 1
}

# Validates a change name (kebab-case).
require_name() {
  [[ $1 =~ ^[a-z0-9][a-z0-9-]*$ ]] || die "name must be kebab-case"
}

# Validates a branch name given to a flow script (--base, the `base:` state key): a valid ref
# name that does not start with `-`. `main` is allowed here; the callers refuse it where needed.
require_branch_name() {
  case $1 in -* | "") die "invalid branch name '$1'" ;; esac
  git check-ref-format --branch "$1" >/dev/null 2>&1 || die "invalid branch name '$1'"
}

# Validates a number argument; $2 names it in the error.
require_number() {
  [[ $1 =~ ^[0-9]+$ ]] || die "$2 must be a number"
}

# Refuses to run on a detached HEAD or on main.
guard_branch() {
  local branch
  branch=$(git symbolic-ref --short HEAD 2>/dev/null) || die "detached HEAD, check out the change branch first"
  [ "$branch" != main ] || die "on main, switch to the change branch first"
  printf '%s\n' "$branch"
}

# Prints the upstream ref (for example origin/my-change) of the current branch
# after fetching that one branch. Returns 1 without upstream, 2 if the fetch fails,
# 3 if the upstream is a local branch.
fetch_upstream() {
  local branch up remote merge ssh
  branch=$(git symbolic-ref --short HEAD 2>/dev/null) || return 1
  up=$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null) || return 1
  remote=$(git config "branch.$branch.remote") || return 1
  merge=$(git config "branch.$branch.merge") || return 1
  [ "$remote" != . ] || return 3
  ssh=${GIT_SSH_COMMAND:-$(git config core.sshCommand || echo ssh)}
  GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="$ssh -o BatchMode=yes" \
    git -c credential.interactive=never fetch -q "$remote" "+$merge:refs/remotes/$up" >/dev/null 2>&1 || return 2
  printf '%s\n' "$up"
}

# Requires an upstream, HEAD equal to it and no uncommitted changes to tracked
# files. Prints the upstream ref. Call after guard_branch.
guard_synced() {
  local up counts ahead behind rc=0
  up=$(fetch_upstream) || rc=$?
  [ "$rc" -ne 1 ] || die "the branch has no upstream, push it first (git push -u)"
  [ "$rc" -ne 3 ] || die "upstream is a local branch, push to the remote with git push -u origin HEAD"
  [ "$rc" -eq 0 ] || die "could not fetch the upstream branch"
  counts=$(git rev-list --left-right --count "HEAD...$up") || die "could not compare HEAD with $up"
  read -r ahead behind <<<"$counts"
  if [ "$ahead" != 0 ] || [ "$behind" != 0 ]; then
    die "the branch differs from $up: $ahead unpushed, $behind behind"
  fi
  git diff --quiet HEAD -- || die "uncommitted changes to tracked files, commit or stash them first"
  printf '%s\n' "$up"
}

# Maps a gate name to its label in the PR description.
gate_label() {
  case "$1" in
    spec) echo Spec ;;
    tests) echo Tests ;;
    code) echo Code ;;
    archived) echo "Change archived" ;;
    *) die "unknown gate '$1' (spec, tests, code or archived)" ;;
  esac
}

# Reads a PR description on stdin and prints it with the "- <label>: <range>"
# line under "## Review ranges" replaced, or added after the section's last
# non-blank line. Fails if the heading is missing.
set_range_line() {
  awk -v label="$1" -v range="$2" '
    BEGIN { line = "- " label ": " range }
    function flush_pending() {
      for (i = 1; i <= nblank; i++) print ""
      nblank = 0
    }
    { sub(/\r$/, "") }
    /^## / {
      if (insec && !done) { print line; done = 1 }
      flush_pending()
      insec = ($0 == "## Review ranges")
      if (insec) found = 1
      print
      next
    }
    insec {
      if ($0 ~ "^- " label ":") { flush_pending(); print line; done = 1; next }
      if ($0 == "") { nblank++; next }
      flush_pending()
      print
      next
    }
    { print }
    END {
      if (!found) exit 3
      if (insec && !done) print line
      flush_pending()
    }
  ' || die "no '## Review ranges' heading in the PR description"
}

# State file (.agents/reports/orchestrator-state.md): one block per issue, blocks
# separated by a blank line, each line `key: value`. The block of an issue is
# the one with the line `issue: <n>`. Keys: change, issue, phase, orchestrator,
# state, delegation, gates (the delegated gates only), approved (the log of
# recorded approvals), unattended, gate-return. Values are one line. Reading is
# tolerant: a leading `- ` or `* `, spaces, a key in any case and `#` before the
# issue number are accepted.

# AWK_STATE_PARSE splits a state line into pk (key, lower case) and pv (value).
# shellcheck disable=SC2016 # awk code
AWK_STATE_PARSE='
  function parse(line,   i) {
    sub(/\r$/, "", line)
    sub(/^[ \t]*([-*][ \t]+)?/, "", line)
    i = index(line, ":")
    if (!i) { pk = ""; pv = ""; return }
    pk = tolower(substr(line, 1, i - 1)); gsub(/[ \t]+$/, "", pk)
    pv = substr(line, i + 1); sub(/^[ \t]+/, "", pv); sub(/[ \t]+$/, "", pv)
  }
  function is_issue(line, n,   v) {
    parse(line)
    if (pk != "issue") return 0
    v = pv; sub(/^#/, "", v)
    return v == n
  }
'

# state_blank_lines <file>: prints the file with lines of only spaces or tabs made
# empty, so awk paragraph mode (RS = "") splits blocks there too and two issue
# blocks never merge into one.
state_blank_lines() {
  sed 's/^[[:space:]]*$//' "$1"
}

# state_get <file> <issue> <key>: prints the value, returns 1 if the issue or
# the key is missing.
state_get() {
  [ -f "$1" ] || return 1
  awk -v issue="$2" -v key="$(printf '%s' "$3" | tr '[:upper:]' '[:lower:]')" "$AWK_STATE_PARSE"'
    BEGIN { RS = ""; FS = "\n" }
    {
      found = 0
      for (i = 1; i <= NF; i++) if (is_issue($i, issue)) found = 1
      if (!found) next
      for (i = 1; i <= NF; i++) {
        parse($i)
        if (pk == key) { print pv; hit = 1; exit }
      }
    }
    END { exit hit ? 0 : 1 }
  ' <(state_blank_lines "$1")
}

# state_set <file> <issue> <key> <value>: sets the key in the issue's block,
# adds the key to the block, or adds a new block. Newlines in the value become
# spaces. Creates the file if it is missing.
state_set() {
  local file=$1 issue=$2 key=$3 value=${4//$'\n'/ } tmp
  require_number "$issue" "issue"
  [[ $key =~ ^[a-z][a-z-]*$ ]] || die "bad state key '$key'"
  [ -f "$file" ] || { mkdir -p "$(dirname "$file")" && : >"$file"; }
  tmp=$(mktemp "$file.XXXXXX") || die "could not create a temporary file next to $file"
  STATE_VALUE=$value awk -v issue="$issue" -v key="$key" "$AWK_STATE_PARSE"'
    BEGIN { RS = ""; ORS = ""; FS = "\n"; value = ENVIRON["STATE_VALUE"]; line = key ": " value }
    {
      found = 0
      for (i = 1; i <= NF; i++) if (is_issue($i, issue)) found = 1
      out = ""
      if (found) {
        set = 0
        for (j = 1; j <= NF; j++) {
          parse($j)
          if (pk == key) { out = out line "\n"; set = 1 }
          else out = out $j "\n"
        }
        if (!set) out = out line "\n"
        done = 1
      } else {
        for (j = 1; j <= NF; j++) out = out $j "\n"
      }
      blocks[++n] = out
    }
    END {
      if (!done) blocks[++n] = "issue: " issue "\n" (key == "issue" ? "" : line "\n")
      for (k = 1; k <= n; k++) print (k > 1 ? "\n" : "") blocks[k]
    }
  ' <(state_blank_lines "$file") >"$tmp" || { rm -f "$tmp"; die "could not update $file"; }
  # The rename is atomic: the state file is whole or untouched; the new text stays in $tmp on failure (F23).
  mv "$tmp" "$file" || die "could not replace $file; the new text is in $tmp"
}

# The one rule for which text of a PR description counts: fenced code blocks
# (``` and ~~~ separately) and HTML comments (also when they start mid-line) are
# removed, keeping their line breaks so line numbers stay. gate-status and
# set_box both use it, and both act on the last gate box that is left.
# shellcheck disable=SC2016 # the backticks are code fences in a jq regex
BODY_JQ_DEFS='
  def blank: gsub("[^\n]"; "");
  def visible:
    gsub("(?<m>(^|\n) {0,3}```[\\s\\S]*?(\n {0,3}```[^\n]*|\\z))"; "\(.m | blank)")
    | gsub("(?<m>(^|\n) {0,3}~~~[\\s\\S]*?(\n {0,3}~~~[^\n]*|\\z))"; "\(.m | blank)")
    | gsub("(?<m><!--[\\s\\S]*?(-->|\\z))"; "\(.m | blank)");
'

# pr_issue <body>: the issue number of a PR description: `Closes #<n>`, else `Part of #<n>`, at a
# line start in the visible text before the first `## ` heading (all of it without one). Prints
# nothing when there is none. Needs jq.
pr_issue() {
  printf '%s' "$1" | jq -Rrs "$BODY_JQ_DEFS"'
    visible | gsub("\r"; "") | split("\n") | (map(test("^## ")) | index(true)) as $h
    | (if $h == null then . else .[:$h] end) | join("\n")
    | [capture("(^|\n)Closes #(?<n>[0-9]+)").n, capture("(^|\n)Part of #(?<n>[0-9]+)").n] | first // empty'
}

# set_box <Label> [suffix]: reads a PR description on stdin and prints it with the
# last visible "- [ ] <Label><suffix>" box ticked (the one gate-status reads; see
# BODY_JQ_DEFS; the suffix defaults to " approved"). If that box is already ticked
# the description is printed unchanged. Fails if the gate has no visible box.
# Other boxes stay as they are. Needs jq.
set_box() {
  local body n suffix=${2- approved}
  command -v jq >/dev/null 2>&1 || die "jq is missing"
  body=$(cat)
  body=${body//$'\r'/}
  n=$(printf '%s\n' "$body" | jq -Rrs --arg label "$1$suffix" "$BODY_JQ_DEFS"'
    visible | split("\n") | to_entries
    | map(select(.value | test("^- \\[[ xX]\\] " + $label)))
    | last // empty
    | if .value | startswith("- [ ]") then .key + 1 else 0 end') || die "could not read the PR description"
  [ -n "$n" ] || die "no '$1$suffix' box in the PR description"
  printf '%s\n' "$body" | awk -v n="$n" 'NR == n { sub(/^- \[ \]/, "- [x]") } { print }'
}

# norm_quote <text>: the form in which a delegation text is compared. Line breaks
# and runs of white space become one space, the ends are trimmed, and quote marks
# around the whole text are removed (the main agent may add them).
norm_quote() {
  local v=$1 prev q
  v=$(printf '%s' "$v" | tr '\r\n\t' '   ' | tr -s ' ')
  prev=
  while [ "$v" != "$prev" ]; do
    prev=$v
    v=${v# }
    v=${v% }
    # " ' and the typographic and angle quotes, as UTF-8 bytes
    for q in '"' "'" $'\xe2\x80\x9c' $'\xe2\x80\x9d' $'\xe2\x80\x9e' $'\xc2\xab' $'\xc2\xbb' $'\xe2\x80\x98' $'\xe2\x80\x99'; do
      v=${v#"$q"}
      v=${v%"$q"}
    done
  done
  printf '%s' "$v"
}

# gate_delegated <state file> <issue> <gate>: succeeds if the gate is named in the
# block's `gates` (as a word; "test" also names the tests gate) or the block says
# `unattended: yes`. `gates` may hold only gate names: any other word (such as
# "not" in "spec, not tests") delegates nothing.
gate_delegated() {
  local gates unattended word
  if unattended=$(state_get "$1" "$2" unattended) && [ "$(printf '%s' "$unattended" | tr '[:upper:]' '[:lower:]')" = yes ]; then return 0; fi
  gates=$(state_get "$1" "$2" gates) || return 1
  gates=$(printf '%s' "$gates" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z\n' ' ')
  local hit=1
  for word in $gates; do
    case $word in spec | test | tests | code | archived) ;; *) return 1 ;; esac
    [ "$word" != "$3" ] || hit=0
    [ "$3 $word" != "tests test" ] || hit=0
  done
  return $hit
}

# Task ticks and review reports: the files that need no review in any range.
TICKS_AND_REPORTS='openspec/changes/[^/]+/tasks\.md$|\.agents/reports/'

# The proposal, design and tasks of the change itself (active or archived folder) may change inside
# a tests range; CHANGE is replaced by the change name (gate-check). only_bookkeeping does not use it.
# shellcheck disable=SC2034
TESTS_RANGE_EXTRA='openspec/changes/(archive/[0-9-]+-)?CHANGE/(proposal|design|tasks)\.md$'

# retry <command>...: runs a gh read up to three times with a pause (FLOW_RETRY_SLEEP seconds,
# default 2). Prints the output of the first success and returns 0, else returns the last
# status. Only for reads; a write (gh pr edit, a comment, gh run rerun) is never retried.
retry() {
  local n=1 rc tmp
  tmp=$(mktemp) || return 1
  while :; do
    rc=0
    "$@" >"$tmp" || rc=$?
    if [ "$rc" -eq 0 ]; then
      cat "$tmp"
      rm -f "$tmp"
      return 0
    fi
    [ "$n" -lt 3 ] || break
    n=$((n + 1))
    sleep "${FLOW_RETRY_SLEEP:-2}"
  done
  rm -f "$tmp"
  return "$rc"
}

# retry_exit <what>: a read that still fails after retry: prints `RETRY could not read <what>`
# and exits 3 (run again; the role text parks after three such runs in a row).
retry_exit() {
  printf 'RETRY could not read %s\n' "$1"
  exit 3
}

# auto_merge <parent 1> <parent 2>: what git makes of a merge, without touching the working tree.
# Prints the tree and then the conflicting files, one per line. Returns 0 without a conflict, 1
# with one, 2 when git cannot do it (`merge-tree --write-tree` needs git 2.38).
auto_merge() {
  local out rc=0
  out=$(git -c core.quotePath=false merge-tree --write-tree --name-only --no-messages "$1" "$2" 2>/dev/null) || rc=$?
  [ "$rc" -le 1 ] && [[ $out =~ ^[0-9a-f]{40} ]] || return 2
  printf '%s\n' "$out"
  return "$rc"
}

# own_steps <from> <to>: the change's own edits between two commits, without what merges of main
# brought in. One line `<a> <b> <merge>` per step, newest first; the step is the diff a..b.
# Commits between merges of main are one step (<merge> is `-`). A merge of main has a second parent
# that is in origin/main. When git makes exactly the same tree without a conflict it is no step;
# else it is a step of its own, from the tree git made (with conflict markers) to the merge.
# When <from> is not on the first-parent line of <to>, or git cannot redo the merge, the merge is
# part of an ordinary step.
own_steps() {
  local from to cur commit p1 p2 p3 last="" out="" auto rc
  from=$(git rev-parse --verify -q "$1^{commit}") && to=$(git rev-parse --verify -q "$2^{commit}") || return 1
  [ "$from" != "$to" ] || return 0
  cur=$to
  while read -r commit p1 p2 p3; do
    [ -n "$commit" ] || continue
    last=$p1
    [ -n "$p2" ] && [ -z "$p3" ] || continue
    git merge-base --is-ancestor "$p2" refs/remotes/origin/main 2>/dev/null || continue
    rc=0
    auto=$(auto_merge "$p1" "$p2") || rc=$?
    [ "$rc" -le 1 ] || continue
    [ "$commit" = "$cur" ] || out+="$commit $cur -"$'\n'
    auto=${auto%%$'\n'*}
    if [ "$rc" = 1 ] || [ "$auto" != "$(git rev-parse "$commit^{tree}")" ]; then out+="$auto $commit $commit"$'\n'; fi
    cur=$p1
  done < <(git rev-list --first-parent --parents "$from..$to")
  if [ "$last" != "$from" ]; then
    printf '%s %s -\n' "$from" "$to"
    return 0
  fi
  [ "$from" = "$cur" ] || out+="$from $cur -"$'\n'
  printf '%s' "$out"
}

# step_names <a> <b> <merge> [<git diff option>...]: the files of one step. A merge edited by hand
# also lists its conflicting files: a conflict can be resolved to exactly the tree git left.
# Fails when git cannot read them: an empty list would mean "nothing to review".
step_names() {
  local a=$1 b=$2 merge=$3
  shift 3
  git -c core.quotePath=false diff --name-only --no-renames "$@" "$a" "$b" || return 1
  # auto_merge returns 1 for a conflict; under pipefail that would fail the caller's pipe.
  [ "$merge" = - ] || { auto_merge "$merge^1" "$merge^2" || [ $? = 1 ]; } | tail -n +2
}

# own_names <from> <to> [<git diff option>...]: the files of all steps.
own_names() {
  local from=$1 to=$2 steps a b merge
  shift 2
  steps=$(own_steps "$from" "$to") || return 1
  while read -r a b merge; do
    [ -z "$a" ] || step_names "$a" "$b" "$merge" "$@" || exit 1
  done <<<"$steps" | LC_ALL=C sort -u
}

# own_lines <from> <to>: the changed lines of all steps; a binary file counts as 1000000.
own_lines() {
  local steps a b merge
  steps=$(own_steps "$1" "$2") || return 1
  while read -r a b merge; do
    [ -z "$a" ] || git diff --numstat --no-renames "$a" "$b" || exit 1
  done <<<"$steps" | awk '$1 == "-" { s += 1000000; next } { s += $1 + $2 } END { print s + 0 }'
}

# same_work <from> <to>: succeeds when <to> is <from>, or a later commit with no own edit between
# other than merges of main that need no review.
same_work() {
  local steps a b merge hand
  [ -n "$1" ] && [ -n "$2" ] || return 1
  [ "$1" != "$2" ] || return 0
  git merge-base --is-ancestor "$1" "$2" 2>/dev/null || return 1
  hand=$(hand_merges "$1" "$2") || return 1
  [ -z "$hand" ] || return 1
  steps=$(own_steps "$1" "$2") || return 1
  while read -r a b merge; do
    [ "$merge" != - ] || git diff --quiet "$a" "$b" || return 1
  done <<<"$steps"
}

# hand_merges <from> <to>: the merges of main that were edited by hand and need a review.
hand_merges() {
  local steps a b merge own skip files
  # In such a merge only reports and the ticks of the branch's own change need no review.
  own=$(git symbolic-ref -q --short HEAD || true)
  skip="^(\.agents/reports/${own:+|openspec/changes/${own//./\\.}/tasks\.md\$})"
  steps=$(own_steps "$1" "$2") || return 1
  while read -r a b merge; do
    [ -n "$a" ] && [ "$merge" != - ] || continue
    files=$(step_names "$a" "$b" "$merge") || return 1
    if [ -n "$files" ] && grep -vE "$skip" <<<"$files" >/dev/null; then printf '%s\n' "$merge"; fi
  done <<<"$steps"
}

# only_bookkeeping <from> <to>: succeeds if the own edits between the two touch only
# files that need no review: task ticks (openspec/changes/<name>/tasks.md), the
# archive move (openspec/changes/archive/**, and deletions under openspec/changes/),
# the spec sync (openspec/specs/**) and review reports (.agents/reports/**). In a merge of
# main that was edited by hand only task ticks and reports count: the others can lose text of main.
only_bookkeeping() {
  local steps a b merge bad
  steps=$(own_steps "$1" "$2") || return 1
  bad=$(hand_merges "$1" "$2") || return 1
  [ -z "$bad" ] || return 1
  while read -r a b merge; do
    [ -n "$a" ] && [ "$merge" = - ] || continue
    bad=$(
      kept=$(git diff --name-only --no-renames --diff-filter=d "$a" "$b") &&
        gone=$(git diff --name-only --no-renames --diff-filter=D "$a" "$b") || exit 1
      [ -z "$kept" ] || grep -vE "^(openspec/specs/|openspec/changes/archive/|$TICKS_AND_REPORTS)" <<<"$kept" || true
      [ -z "$gone" ] || grep -vE '^openspec/changes/' <<<"$gone" || true
    ) || return 1
    [ -z "$bad" ] || return 1
  done <<<"$steps"
}

# base_conflict <base>: whether HEAD conflicts with origin/<base>, fetched first. Changes nothing in
# the working tree. Returns 0 without a conflict; 1 with one (prints the files); 2 when origin
# cannot be read now; 3 when it can never work (prints why).
base_conflict() {
  local base=$1 out rc=0
  if ! git check-ref-format --branch "$base" >/dev/null 2>&1 || [[ $base == -* ]]; then
    printf "the PR base '%s' is not a valid branch name\n" "$base"
    return 3
  fi
  if ! git fetch -q origin "+refs/heads/$base:refs/remotes/origin/$base" >/dev/null 2>&1; then
    git ls-remote --exit-code --heads origin "refs/heads/$base" >/dev/null 2>&1 || rc=$?
    [ "$rc" = 2 ] || return 2
    printf 'the PR base branch %s is gone from origin\n' "$base"
    return 3
  fi
  out=$(auto_merge "refs/remotes/origin/$base" HEAD) || rc=$?
  case $rc in
    0) ;;
    1) printf '%s\n' "$out" | tail -n +2 ;;
    *)
      echo "git cannot compute the merge (git 2.38 or newer is needed)"
      return 3
      ;;
  esac
  return "$rc"
}

# warn_conflict <pr base> <base in the state block, or "">: the conflict warning of pr-draft and
# pr-ready, on stderr. Returns base_conflict's status (1 is a conflict); never stops the caller.
warn_conflict() {
  local out rc=0
  out=$(base_conflict "$1") || rc=$?
  case $rc in
    0) ;;
    1) echo "warning: the branch conflicts with $1 in: $(printf '%s' "$out" | tr '\n' ' '). $(conflict_help "$1" "$2")" >&2 ;;
    2) echo "warning: could not read origin/$1, conflicts were not checked" >&2 ;;
    *) echo "warning: $out; conflicts were not checked" >&2 ;;
  esac
  return "$rc"
}

# conflict_help <pr base> <base in the state block, or "">: what to do about a conflict.
conflict_help() {
  if [ "$1" != main ] || { [ -n "$2" ] && [ "$2" != main ]; }; then
    echo "the PR is stacked: merge nothing into it; when the parent has landed the main agent runs scripts/flow/restack; if it has not landed, or restack refuses, the issue is parked"
  else
    echo "merge main once: git fetch origin main && git merge origin/main; resolve, run the tests of these files, commit, push, request again"
  fi
}

# The jq filter that picks the run to read out of `gh run list`, shared by ci_read and ci-watch.
# shellcheck disable=SC2016 # jq variables
LIVE_RUN_JQ='map(select(.conclusion != "cancelled")) as $live
  | map(. as $run | select(.conclusion != "cancelled"
      or ($live | any(.databaseId > $run.databaseId or .createdAt == $run.createdAt) | not)))
  | sort_by([.createdAt, .databaseId]) | last // empty'

# ci_read <pr> <sha>: prints one line `<bucket>\t<job>` per CI job of the head, in the
# buckets gh pr checks used (pass, fail, pending, skipping). It reads the newest
# `pull_request` run of ci.yml for the sha (a workflow_dispatch run is not considered).
# A cancelled run is skipped when a non-cancelled run has a higher id or the same createdAt (it
# was superseded); a later cancelled run with a higher id counts. Any other createdAt tie goes to
# the higher id.
# No run, or a run expected after the PR's latest ready_for_review event or after the
# optional <since> (UTC, 2006-01-02T15:04:05Z) and not listed yet, gives the single line
# `pending<TAB>ci-ok`; the timeline can list the ready event late, so pr-ready passes the
# time it called gh pr ready. A run that is not completed maps its finished jobs and gives
# the others (no conclusion yet) pending, plus pending ci-ok; a completed run maps its own jobs, and one
# without a ci-ok job gets `fail<TAB>ci-ok`. Returns 1 with a message when gh fails.
ci_read() {
  local pr=$1 sha=$2 since=${3:-} run id status created ready jobs
  local map='if (.conclusion // "") == "" then "pending" elif .conclusion == "success" then "pass" elif .conclusion == "skipped" then "skipping" else "fail" end'
  run=$(gh run list --workflow ci.yml --commit "$sha" --event pull_request \
    --json databaseId,status,conclusion,createdAt \
    --jq "$LIVE_RUN_JQ"'
      | [.databaseId, .status, .createdAt] | @tsv') ||
    { echo "could not read the CI runs (gh run list failed)" >&2; return 1; }
  ready=$(gh api --paginate "repos/{owner}/{repo}/issues/$pr/timeline" \
    --jq '.[] | select(.event == "ready_for_review") | .created_at') ||
    { echo "could not read the PR timeline (gh api failed)" >&2; return 1; }
  ready=$(printf '%s\n%s\n' "$ready" "$since" | sort | tail -n 1)
  if [ -z "$run" ]; then
    printf 'pending\tci-ok\n'
    return 0
  fi
  IFS=$'\t' read -r id status created <<<"$run"
  # Equal timestamps are not later; the run for the ready event is not listed yet.
  if [ -n "$ready" ] && [[ $ready > $created ]]; then
    printf 'pending\tci-ok\n'
    return 0
  fi
  if [ "$status" != completed ]; then
    jobs=$(gh run view "$id" --json jobs --jq ".jobs[] | ($map) + \"\\t\" + .name") ||
      { echo "could not read the CI jobs (gh run view failed)" >&2; return 1; }
    { [ -z "$jobs" ] || printf '%s\n' "$jobs"; printf 'pending\tci-ok\n'; } | awk -F'\t' '!seen[$2]++'
    return 0
  fi
  jobs=$(gh run view "$id" --json jobs --jq ".jobs[] | ($map) + \"\\t\" + .name") ||
    { echo "could not read the CI jobs (gh run view failed)" >&2; return 1; }
  [ -z "$jobs" ] || printf '%s\n' "$jobs"
  printf '%s\n' "$jobs" | awk -F'\t' '$2 == "ci-ok" { f = 1 } END { exit f ? 0 : 1 }' || printf 'fail\tci-ok\n'
}

# parse_report <file>: reads the findings block of a report file.
# A report ends with exactly one fenced block labelled findings that holds JSON (see
# .agents/roles/snippets/report-format.md); prose is never parsed. parse_report prints one tag
# line per element: H <sha> (the head, or the end of the range), F <id> <severity> <mark>,
# L <id> <carried id> (after a finding whose class starts "F<n> carried over"), Q <id>, C <ids>, S,
# R <text> (a non-blank red, as written), G <a..b> (the range, when the report has one),
# A <text> (a non-blank reapproval, as written). A red or reapproval with a control character
# (newline, tab, CR) is an error, so a tag line cannot be injected. A problem goes to stderr and returns 1.
parse_report() {
  local file=$1 line in_fence=0 fences=0 json="" err
  local fence='^[[:space:]]*```[[:space:]]*$' open_fence='^[[:space:]]*```findings[[:space:]]*$'
  [ -s "$file" ] || { echo "empty file" >&2; return 1; }
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    if [ "$in_fence" = 1 ]; then
      if [[ $line =~ $fence ]]; then in_fence=0; else json="$json$line"$'\n'; fi
    elif [[ $line =~ $open_fence ]]; then
      fences=$((fences + 1))
      in_fence=1
    fi
  done <"$file"
  [ "$fences" -gt 0 ] || { echo "no findings block" >&2; return 1; }
  [ "$fences" -eq 1 ] || { echo "$fences findings blocks, exactly one is allowed" >&2; return 1; }
  [ "$in_fence" = 0 ] || { echo "the findings block is not closed" >&2; return 1; }
  printf '%s' "$json" | jq -e . >/dev/null 2>&1 || { echo "the findings block is not valid JSON" >&2; return 1; }
  err=$(printf '%s' "$json" | jq -r '
    def fail(m): error("findings block: " + m);
    def nonempty: type == "string" and (gsub("[[:space:]]"; "") | length) > 0;
    (if type == "object" then . else fail("not a JSON object") end)
    | (if has("head") == has("range") then fail("exactly one of head or range is required") else . end)
    | (if has("head") then
         (if (.head | type == "string" and test("^[0-9a-f]{7,40}$")) then . else fail("head is not 7-40 hex characters") end)
       else
         (if (.range | type == "string" and test("^[0-9a-f]{7,40}[.][.][0-9a-f]{7,40}$")) then . else fail("range is not <a>..<b> with 7-40 hex characters each") end)
       end)
    | (if (.sources_skipped | nonempty) then . else fail("sources_skipped is missing or empty") end)
    | def ctrl: explode | any(. < 32 or . == 127);
      (if (has("red") | not) or (.red | type == "string") then . else fail("red is not a string") end)
    | (if (has("red") | not) or (.red | ctrl | not) then . else fail("red has a control character (newline, tab)") end)
    | (if (has("reapproval") | not) or (.reapproval | type == "string") then . else fail("reapproval is not a string") end)
    | (if (has("reapproval") | not) or (.reapproval | ctrl | not) then . else fail("reapproval has a control character (newline, tab)") end)
    | (if (.findings | type) == "array" then . else fail("findings is missing or not a list") end)
    | (if (.questions | type) == "array" then . else fail("questions is missing or not a list") end)
    | (if (.closes | type) == "array" then . else fail("closes is missing or not a list") end)
    | (.findings[] | if type != "object" then fail("a finding is not an object")
        elif (.id | type == "string" and test("^F[0-9]+$") | not) then fail("a finding has no id F<n>")
        elif ((.severity // "") | IN("high", "medium", "low") | not) then fail(.id + " has no valid severity")
        elif ((.mark // "") | IN("fix-in-pr", "issue", "fix-in-spec", "engineer-decision") | not) then fail(.id + " has no valid mark")
        elif (.class | nonempty | not) then fail(.id + " has no class")
        else empty end),
      (.questions[] | if type != "object" then fail("a question is not an object")
        elif (.id | type == "string" and test("^Q[0-9]+$") | not) then fail("a question has no id Q<n>")
        elif (.text | nonempty | not) then fail(.id + " has no text")
        else empty end),
      (.closes[] | if type == "string" and test("^[FQ][0-9]+$") then empty else fail("closes holds something that is not an id F<n> or Q<n>") end)
    ' 2>&1 >/dev/null) || { printf '%s\n' "$err" | head -n 1 | sed -E 's/^jq: error \(at [^)]*\): //' >&2; return 1; }
  printf '%s' "$json" | jq -r '
    "H " + (if has("head") then .head else (.range | split("..")[1]) end),
    (.findings[] | .id as $id | "F \($id) \(.severity) \(.mark)",
      ((.class | capture("^(?<c>F[0-9]+) carried over"; "i")?) | select(. != null) | "L \($id) \(.c | ascii_upcase)")),
    (.questions[] | "Q \(.id)"),
    (if (.closes | length) > 0 then "C " + (.closes | join(" ")) else empty end),
    "S",
    (if ((.red // "") | gsub("[[:space:]]"; "") | length) > 0 then "R " + .red else empty end),
    (if has("range") then "G " + .range else empty end),
    (if ((.reapproval // "") | gsub("[[:space:]]"; "") | length) > 0 then "A " + .reapproval else empty end)'
}

# report_max_ids <dir> <role>: prints "<highest F number> <highest Q number>" over the
# rounds of the role in the directory (0 when there is none). The role match is exact
# (frontend-spec-critic is not spec-critic). Only files whose findings block parses count.
report_max_ids() {
  local dir=$1 role=$2 f base
  for f in "$dir"/*.md; do
    [ -f "$f" ] || continue
    base=$(basename "$f")
    [[ $base =~ ^(.+)-([0-9]+)\.md$ ]] || continue
    [ "${BASH_REMATCH[1]}" = "$role" ] || continue
    parse_report "$f" 2>/dev/null || true
  done | awk '
    ($1 == "F" || $1 == "Q") {
      n = substr($2, 2) + 0
      if ($1 == "F") { if (n > f) f = n } else if (n > q) q = n
    }
    END { print f + 0, q + 0 }'
}

# Restack carry (design SD5). `restack` posts one comment per run:
#   <!-- flow --> Restack: <old head> -> <new head>; own diff unchanged (...); map: <old>=<new> ...; <Gate>: a..b -> c..d
# gate-check and gate-status read it with restack_load and map old hashes with rs_resolve.
# Globals: RS_MAP (lines "<old> <new>", full hashes), RS_ITEMS (lines "<Gate> a b c d <time>"),
# RS_ERR (set when two comments map one hash differently).

# Empty until restack_load runs: commit_of also works without it.
RS_MAP=""
RS_ITEMS=""
RS_ERR=""

# restack_load <comments-file> <requests-file> [<head> [<Gate>]]: <comments-file> has the Restack comments
# of the PR author, one `<time><TAB><first line>` per line; <requests-file> has every gate request,
# `<Gate><TAB><a><TAB><b><TAB><time>`. A comment counts only when (a) at least one of its gate
# items has an old range that is a request range of that gate or the new range of an earlier
# accepted item (a hash matches by prefix), and (b) every mapped commit chains to HEAD (the last
# new commit of the chain exists and is HEAD or an ancestor of it). Others are ignored. With a
# <Gate> (Spec, Tests or Code) only the items of that gate count, so a comment without an item
# for the gate being read maps nothing.
restack_load() {
  RS_MAP=""
  RS_ITEMS=""
  RS_ERR=""
  local comments=$1 requests=$2 head=${3:-} only=${4:-} time line seg segs pair k v item_gate a b c d
  local cand_map cand_items ok accepted rg_re old_re changed=0 pass
  [ -n "$head" ] || head=$(git rev-parse HEAD 2>/dev/null) || return 0
  rg_re='^(Spec|Tests|Code): ([0-9a-f]{7,40})\.\.([0-9a-f]{7,40}) -> ([0-9a-f]{7,40})\.\.([0-9a-f]{7,40})$'
  old_re='^<!-- flow --> Restack: [0-9a-f]{40} -> [0-9a-f]{40}$'
  local -a ctime=() cmap=() citems=()
  while IFS=$'\t' read -r time line; do
    [ -n "$time" ] || continue
    cand_map=""
    cand_items=""
    ok=1
    accepted=0
    IFS=';' read -r -a segs <<<"$line"
    [[ ${segs[0]} =~ $old_re ]] || continue
    for seg in "${segs[@]:1}"; do
      seg=${seg# }
      if [[ $seg == "map: "* ]]; then
        for pair in ${seg#map: }; do
          k=${pair%%=*}
          v=${pair#*=}
          if [[ $k =~ ^[0-9a-f]{40}$ && $v =~ ^[0-9a-f]{40}$ ]]; then cand_map="$cand_map$k $v"$'\n'; else ok=0; fi
        done
      elif [[ $seg =~ $rg_re ]]; then
        [ -z "$only" ] || [ "${BASH_REMATCH[1]}" = "$only" ] || continue
        cand_items="$cand_items${BASH_REMATCH[1]} ${BASH_REMATCH[2]} ${BASH_REMATCH[3]} ${BASH_REMATCH[4]} ${BASH_REMATCH[5]} $time"$'\n'
      fi
    done
    [ "$ok" = 1 ] && [ -n "$cand_map" ] || continue
    ctime+=("$time")
    cmap+=("$cand_map")
    citems+=("$cand_items")
  done <"$comments"
  # Validate the old ranges in time order (a later comment may chain on an earlier one), then
  # drop the comments whose commits do not chain to HEAD; repeat while something drops.
  local -a keep=()
  local i n=${#ctime[@]}
  for ((i = 0; i < n; i++)); do keep[i]=1; done
  for pass in 1 2 3 4 5; do
    changed=0
    RS_MAP=""
    RS_ITEMS=""
    for ((i = 0; i < n; i++)); do
      [ "${keep[i]}" = 1 ] || continue
      accepted=""
      while read -r item_gate a b c d time; do
        [ -n "$item_gate" ] || continue
        if rs_range_known "$item_gate" "$a" "$b" "$requests"; then
          accepted="$accepted$item_gate $a $b $c $d $time"$'\n'
        fi
      done <<<"${citems[i]}"
      if [ -z "$accepted" ]; then
        keep[i]=0
        changed=1
        continue
      fi
      RS_MAP="$RS_MAP${cmap[i]}"
      RS_ITEMS="$RS_ITEMS$accepted"
    done
    # The chain of every kept pair must end at HEAD or an ancestor of it.
    for ((i = 0; i < n; i++)); do
      [ "${keep[i]}" = 1 ] || continue
      while read -r k v; do
        [ -n "$k" ] || continue
        v=$(rs_final "$v")
        if ! git cat-file -e "$v^{commit}" 2>/dev/null || ! git merge-base --is-ancestor "$v" "$head" 2>/dev/null; then
          keep[i]=0
          changed=1
          break
        fi
      done <<<"${cmap[i]}"
    done
    [ "$changed" = 1 ] || break
  done
  RS_MAP=""
  RS_ITEMS=""
  for ((i = 0; i < n; i++)); do
    [ "${keep[i]}" = 1 ] || continue
    RS_MAP="$RS_MAP${cmap[i]}"
    while read -r item_gate a b c d time; do
      [ -n "$item_gate" ] || continue
      rs_range_known "$item_gate" "$a" "$b" "$requests" && RS_ITEMS="$RS_ITEMS$item_gate $a $b $c $d $time"$'\n'
    done <<<"${citems[i]}"
  done
  RS_MAP=$(printf '%s' "$RS_MAP" | sort -u)
  # One old hash must not map to two different new hashes.
  if [ -n "$RS_MAP" ] && [ "$(printf '%s\n' "$RS_MAP" | awk '{ print $1 }' | uniq -d | head -n 1)" != "" ]; then
    RS_ERR="two Restack comments map $(printf '%s\n' "$RS_MAP" | awk '{ print $1 }' | uniq -d | head -n 1 | cut -c1-7) to different commits"
  fi
  return 0
}

# rs_prefix <x> <y>: succeeds when one hash is a prefix of the other.
rs_prefix() {
  case $1 in "$2"*) return 0 ;; esac
  case $2 in "$1"*) return 0 ;; esac
  return 1
}

# rs_range_known <Gate> <a> <b> <requests-file>: the range is a request range of the gate, or the
# new range of an item accepted so far (two restacks chain).
rs_range_known() {
  local g a b ra rb t
  while IFS=$'\t' read -r g ra rb t; do
    [ "$g" = "$1" ] || continue
    rs_prefix "$ra" "$2" && rs_prefix "$rb" "$3" && return 0
  done <"$4"
  while read -r g _ _ ra rb _; do
    [ "$g" = "$1" ] || continue
    rs_prefix "$ra" "$2" && rs_prefix "$rb" "$3" && return 0
  done <<<"$RS_ITEMS"
  return 1
}

# rs_final <full hash>: follows the map to its last new hash.
rs_final() {
  local h=$1 n=0 nxt
  while [ "$n" -lt 20 ]; do
    nxt=$(printf '%s\n' "$RS_MAP" | awk -v k="$h" '$1 == k { print $2; exit }')
    [ -n "$nxt" ] || break
    h=$nxt
    n=$((n + 1))
  done
  printf '%s\n' "$h"
}

# rs_resolve <hex, 7-40>: prints the full new hash when the argument is (a prefix of) exactly one
# old hash of the map. Returns 1 for no match, 2 for an ambiguous prefix.
rs_resolve() {
  local keys
  [ -n "$RS_MAP" ] || return 1
  keys=$(printf '%s\n' "$RS_MAP" | awk -v p="$1" 'index($1, p) == 1 { print $1 }' | sort -u)
  [ -n "$keys" ] || return 1
  [ "$(printf '%s\n' "$keys" | wc -l | tr -d ' ')" = 1 ] || return 2
  rs_final "$keys"
}

# commit_of <hash>: the full commit a report, request or log hash means: through the restack map
# first, then rev-parse. An ambiguous prefix prints nothing and appends a line to $RS_AMBIG_FILE.
commit_of() {
  local r rc=0
  if [[ $1 =~ ^[0-9a-f]{7,40}$ ]]; then
    r=$(rs_resolve "$1") || rc=$?
    if [ "$rc" = 0 ]; then
      printf '%s\n' "$r"
      return 0
    elif [ "$rc" = 2 ]; then
      [ -z "${RS_AMBIG_FILE:-}" ] || printf '%s\n' "$1" >>"$RS_AMBIG_FILE"
      return 0
    fi
  fi
  git rev-parse --verify -q "$1^{commit}" 2>/dev/null || true
}

# The milestone of the issues that main-red and main-flaky file.
RED_MILESTONE="15 Red main"

# red_milestone: sets red_milestone_args to `--milestone <name>` when the open milestone exists,
# else to nothing and says why. The first call reads; later calls keep its answer.
red_milestone_args=()
red_milestone_read=""
red_milestone() {
  local out
  [ -z "$red_milestone_read" ] || return 0
  red_milestone_read=1
  if ! out=$(retry gh api "repos/{owner}/{repo}/milestones?state=open&per_page=100" 2>/dev/null); then
    printf "could not read the milestones: new issues get no milestone\n"
  elif jq -e --arg m "$RED_MILESTONE" 'any(.[]; .title == $m)' >/dev/null 2>&1 <<<"$out"; then
    red_milestone_args=(--milestone "$RED_MILESTONE")
  else
    printf "milestone '%s' not found: new issues get no milestone\n" "$RED_MILESTONE"
  fi
}

# Reduces a test name to [A-Za-z0-9_.$ -]: other characters (a display name starts with `[` here) become a space.
reduce_name() {
  tr -c 'A-Za-z0-9_.$ \n-' ' ' | tr -s ' ' | sed -E 's/^ //; s/ +$//' | cut -c1-150
}

# Extracts the failed tests of a Gradle log as `<Class>.<name>` lines (the simple class name, the
# reduced display name: everything Gradle prints between `<Class> > ` and ` FAILED`).
failed_tests() {
  local tab=$'\t'
  sed -E "s/^[^${tab}]*${tab}[^${tab}]*${tab}[^ ]* //" |
    sed -nE "s/^([A-Za-z0-9_.\$]+) > (.+) FAILED\$/\\1${tab}\\2/p" |
    awk -F'\t' '{ n = split($1, p, "."); print p[n] "." $2 }' | reduce_name | sed -E 's/^([^. ]+)\. /\1./' | LC_ALL=C sort -u
}

# The title of an issue for a test: reduced; a name that lost a letter or was cut gets a hash of
# the full name. Only tests whose names differ in nothing but ASCII signs share an issue.
test_name() {
  local full=$1 short
  short=$(printf '%s\n' "$full" | reduce_name)
  if [ "${#full}" -gt 140 ] || LC_ALL=C grep -q '[^ -~]' <<<"$full"; then
    short="$(printf '%s' "$short" | cut -c1-140 | sed 's/ *$//') $(printf '%s' "$full" | sha256sum | cut -c1-8)"
  fi
  printf '%s\n' "$short"
}

# report_tests <vitest|e2e> <report> [<status>]: the failed tests of a JSON report, one object per
# line: {name, project, error, file, title}; {"outside": true} is an error that belongs to no
# file. For e2e <status> is `unexpected` (default) or `flaky` (failed, then passed on the retry);
# the spec folder of an e2e name is the last part of the report's `.config.rootDir` (`e2e` without it).
# Fails when the report is unreadable.
report_tests() {
  local kind=$1 file=$2 status=${3:-unexpected}
  # shellcheck disable=SC2016
  local clean='def clean: (. // "") | tostring | gsub("\u001b\\[[0-9;?]*[A-Za-z]"; "") | gsub("[\u0000-\u0009\u000b-\u001f\u007f]"; "")
    | split("\n") | map(select(test("\\S"))) | .[0:5] | join("\n") | .[0:500];'
  if [ "$kind" = vitest ]; then
    jq -c "$clean"'
      .testResults[] | (.name | sub("^.*?/frontend/(?=src/)"; "")) as $file
      | [.assertionResults[]? | select(.status == "failed")] as $tests
      | ($tests[] | {name: ([$file] + .ancestorTitles + [.title] | join(" ")), project: "", error: (.failureMessages[0] | clean)}),
        (select(.status == "failed" and (($tests | length) == 0 or (.message // "") != ""))
          | {name: $file, project: "", error: (.message | clean)})' "$file"
  else
    jq -c --arg status "$status" "$clean"'
      ((.config.rootDir // "") | split("/") | map(select(. != "")) | last // "e2e") as $dir
      | def walk_suites($titles): (.specs[]? as $spec | $spec.tests[] | select(.status == $status)
          | {name: ([$dir + "/" + $spec.file] + $titles + [$spec.title] | join(" ")), project: .projectName,
             error: ([.results[]? | .error.message // empty] | first | clean),
             file: $spec.file, title: ($titles + [$spec.title] | join(" "))}),
        (.suites[]? | walk_suites($titles + [.title]));
      (.suites[] | walk_suites([])), (.errors[]? | select($status == "unexpected") | {outside: true})' "$file"
  fi
}

#!/usr/bin/env bash
set -euo pipefail

readonly GITLAB_URL="${GITLAB_URL:-https://gitlab.com}"
readonly PROJECT_ID="${PROJECT_ID:-}"
readonly TARGET_BRANCH="${TARGET_BRANCH:-main}"
readonly TOKEN="${TOKEN:-}"
readonly MAX_PASSES="${MAX_PASSES:-30}"
readonly PASS_SLEEP_SECONDS="${PASS_SLEEP_SECONDS:-20}"

if [ -z "$PROJECT_ID" ] || [ "$PROJECT_ID" = "12345678" ]; then
  echo "Set PROJECT_ID to your numeric GitLab project ID before running." >&2
  exit 1
fi

if [ -z "$TOKEN" ] || [ "$TOKEN" = "glpat-xxxxxxxx" ]; then
  echo "Set TOKEN to a real GitLab access token before running." >&2
  exit 1
fi

list_tmp="$(mktemp)"
user_tmp="$(mktemp)"

extract_message() {
  local json_path="$1"
  jq -cr '.message // .error // .' "$json_path" 2>/dev/null || cat "$json_path"
}

cleanup() {
  rm -f "$user_tmp"
  rm -f "$list_tmp"
}

trap cleanup EXIT

fetch_open_mrs() {
  local list_status
  list_status="$(curl -sS -o "$list_tmp" -w "%{http_code}" \
    --header "PRIVATE-TOKEN: $TOKEN" \
    --get "$GITLAB_URL/api/v4/projects/$PROJECT_ID/merge_requests" \
    --data-urlencode "state=opened" \
    --data-urlencode "target_branch=$TARGET_BRANCH" \
    --data-urlencode "per_page=100" \
    --data-urlencode "order_by=created_at" \
    --data-urlencode "sort=asc")"
  if [ "$list_status" != "200" ]; then
    echo "List request failed (HTTP $list_status)." >&2
    echo "$(extract_message "$list_tmp")" >&2
    exit 1
  fi
  if ! jq -e 'type == "array"' "$list_tmp" >/dev/null; then
    echo "Unexpected response payload from GitLab API (expected array)." >&2
    echo "$(jq -cr '.' "$list_tmp" 2>/dev/null || cat "$list_tmp")" >&2
    exit 1
  fi
}

user_status="$(curl -sS -o "$user_tmp" -w "%{http_code}" \
  --header "PRIVATE-TOKEN: $TOKEN" \
  "$GITLAB_URL/api/v4/user")"

if [ "$user_status" != "200" ]; then
  echo "Token check failed (HTTP $user_status)." >&2
  echo "$(extract_message "$user_tmp")" >&2
  exit 1
fi

user_label="$(jq -r '.username // "(unknown user)"' "$user_tmp" 2>/dev/null || echo "(unknown user)")"
echo "Authenticated as $user_label"

pass_number=1
queued_total=0
while [ "$pass_number" -le "$MAX_PASSES" ]; do
  fetch_open_mrs

  mr_count="$(jq 'length' "$list_tmp")"
  if [ "$mr_count" -eq 0 ]; then
    echo "No open merge requests remain on '$TARGET_BRANCH'."
    exit 0
  fi

  echo
  echo "Pass $pass_number/$MAX_PASSES: $mr_count open merge request(s)"
  jq -r '.[] | "!\(.iid)\t\(.detailed_merge_status // "unknown")\t\(.title // "(no title)")"' "$list_tmp"

  pass_queued=0
  pass_waiting=0
  pass_blocked=0

  while IFS= read -r iid; do
    detail_tmp="$(mktemp)"
    merge_tmp="$(mktemp)"

    detail_status="$(curl -sS -o "$detail_tmp" -w "%{http_code}" \
      --header "PRIVATE-TOKEN: $TOKEN" \
      "$GITLAB_URL/api/v4/projects/$PROJECT_ID/merge_requests/$iid?with_merge_status_recheck=true")"
    if [ "$detail_status" != "200" ]; then
      echo "failed !${iid} (HTTP $detail_status while checking status): $(extract_message "$detail_tmp")"
      rm -f "$detail_tmp"
      rm -f "$merge_tmp"
      pass_blocked=$((pass_blocked + 1))
      continue
    fi

    merge_status="$(jq -r '.detailed_merge_status // "unknown"' "$detail_tmp")"
    merge_payload="should_remove_source_branch=true"

    if [ "$merge_status" = "ci_must_pass" ] || [ "$merge_status" = "ci_still_running" ] || [ "$merge_status" = "status_checks_must_pass" ]; then
      merge_payload="auto_merge=true&should_remove_source_branch=true"
    elif [ "$merge_status" = "unchecked" ] || [ "$merge_status" = "checking" ] || [ "$merge_status" = "preparing" ] || [ "$merge_status" = "approvals_syncing" ]; then
      echo "waiting !${iid} ($merge_status): will retry automatically."
      rm -f "$detail_tmp"
      rm -f "$merge_tmp"
      pass_waiting=$((pass_waiting + 1))
      continue
    elif [ "$merge_status" != "mergeable" ]; then
      echo "blocked !${iid} ($merge_status): merge checks not satisfied."
      rm -f "$detail_tmp"
      rm -f "$merge_tmp"
      pass_blocked=$((pass_blocked + 1))
      continue
    fi

    code="$(curl -sS -o "$merge_tmp" -w "%{http_code}" \
      --request PUT \
      --header "PRIVATE-TOKEN: $TOKEN" \
      --data "$merge_payload" \
      "$GITLAB_URL/api/v4/projects/$PROJECT_ID/merge_requests/$iid/merge")"
    if [ "$code" = "200" ] || [ "$code" = "201" ] || [ "$code" = "202" ]; then
      echo "queued !${iid} ($merge_status)"
      pass_queued=$((pass_queued + 1))
      queued_total=$((queued_total + 1))
    else
      echo "failed !${iid} (HTTP $code, status $merge_status): $(extract_message "$merge_tmp")"
      pass_blocked=$((pass_blocked + 1))
    fi
    rm -f "$detail_tmp"
    rm -f "$merge_tmp"
  done < <(jq -r '.[].iid' "$list_tmp")

  echo "Pass $pass_number summary: queued=$pass_queued waiting=$pass_waiting blocked=$pass_blocked"

  if [ "$pass_waiting" -eq 0 ] && [ "$pass_queued" -eq 0 ]; then
    echo "No additional merge progress is possible right now."
    echo "Remaining MRs need manual intervention (conflicts/approvals/checks) or another run later."
    exit 0
  fi

  if [ "$pass_number" -lt "$MAX_PASSES" ]; then
    echo "Sleeping ${PASS_SLEEP_SECONDS}s before next pass..."
    sleep "$PASS_SLEEP_SECONDS"
  fi

  pass_number=$((pass_number + 1))
done

echo "Reached MAX_PASSES=$MAX_PASSES. Total queued this run: $queued_total"
echo "Re-run the script later to continue if some MRs are still waiting."

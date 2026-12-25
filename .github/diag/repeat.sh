# Temporary: runs the flaky test many times, with the worker's swallowed error written to a file.
sed -i 's|// Silent on any network or registry error.|fs.appendFileSync(process.env.DIAG_LOG, e.code + " " + e.syscall + String.fromCharCode(10));|; s|} catch {$|} catch (e) {|' dist/src/newerVersion.js
export DIAG_LOG="$RUNNER_TEMP/errors.log"; touch "$DIAG_LOG"
failed=0
for i in $(seq 600); do
  node --test --test-name-pattern="from yesterday" dist/tests/newerVersion.test.js >"$RUNNER_TEMP/out.txt" 2>&1 || failed=$((failed+1))
done
echo "failed runs of 600: $failed"
sort "$DIAG_LOG" | uniq -c; tail -30 "$RUNNER_TEMP/out.txt"

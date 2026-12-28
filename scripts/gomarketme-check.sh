set -euo pipefail
adb install -t android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -b crash -c
adb shell ping -c 1 4v9008q1a5.execute-api.us-west-2.amazonaws.com || true
adb shell am start -W -n com.waiwiser.studylamb/.MainActivity
sleep 100
adb logcat -d | grep -E 'GMPROBE|GoMarketMe' | head -40 || true
if adb logcat -b crash -d | grep -q com.waiwiser.studylamb; then adb logcat -b crash -d | tail -40; exit 1; fi
adb shell pidof com.waiwiser.studylamb

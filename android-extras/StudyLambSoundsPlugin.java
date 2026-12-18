package com.waiwiser.studylamb;

import android.app.NotificationManager;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "StudyLambSounds")
public class StudyLambSoundsPlugin extends Plugin {
    private static final Set<String> CUES = new HashSet<>(Arrays.asList(
        "opener", "correct", "combo-small", "combo-big", "streak", "quest"
    ));
    private MediaPlayer current;

    @PluginMethod
    public void play(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String cue = call.getString("cue");
            try {
                AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                NotificationManager notifications = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
                if (!CUES.contains(cue) || audio == null || audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL ||
                    audio.getStreamVolume(AudioManager.STREAM_SYSTEM) == 0 || audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0 || notifications == null ||
                    notifications.getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL) return;
                stopCurrent();
                try (AssetFileDescriptor file = getContext().getAssets().openFd("public/sounds/" + cue + ".wav")) {
                    MediaPlayer player = new MediaPlayer();
                    current = player;
                    player.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                    player.setDataSource(file.getFileDescriptor(), file.getStartOffset(), file.getLength());
                    player.setOnPreparedListener(p -> { if (current == p) p.start(); });
                    player.setOnCompletionListener(p -> { if (current == p) stopCurrent(); });
                    player.setOnErrorListener((p, what, extra) -> { if (current == p) stopCurrent(); return true; });
                    player.prepareAsync();
                }
            } catch (Exception ignored) {
                stopCurrent(); // Feedback is optional; a missing sound can't interrupt studying.
            } finally {
                call.resolve();
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> { stopCurrent(); call.resolve(); });
    }

    @Override
    protected void handleOnPause() { stopCurrent(); }

    private void stopCurrent() {
        if (current != null) { current.release(); current = null; }
    }
}

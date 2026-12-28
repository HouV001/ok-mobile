package app.okmanager.mobile;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;

/**
 * Gets a watch going again that the phone has held still, or ended. Many phones do that to an app that is out of sight,
 * whatever it is doing, and leave its notification standing as if all was well. The alarm is always put off by a watch
 * that goes on, so it only comes when there is something to mend.
 */
public final class WatchAlarm extends BroadcastReceiver {
    private static final String PC = "pc", WELL_AT = "wellAt";
    private static final long AHEAD_MS = 60000;
    private static final long LOOK_MS = 8000; // Android wants a receiver to be done within ten seconds.

    /** The watch goes on: not yet. */
    static void putOff(Context context, String pc) {
        long now = SystemClock.elapsedRealtime();
        PendingIntent wake = wake(context, new Intent(context, WatchAlarm.class).putExtra(PC, pc).putExtra(WELL_AT, now));
        PlanAlarm.exactly(context.getSystemService(AlarmManager.class), AlarmManager.ELAPSED_REALTIME_WAKEUP, now + AHEAD_MS, wake);
    }

    static void cancel(Context context) {
        context.getSystemService(AlarmManager.class).cancel(wake(context, new Intent(context, WatchAlarm.class)));
    }

    private static PendingIntent wake(Context context, Intent intent) {
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (MainActivity.isInFront()) return;
        Store store = new Store(context);
        Store.Pc pc = store.find(String.valueOf(intent.getStringExtra(PC)));
        if (pc == null) return;
        long still = SystemClock.elapsedRealtime() - intent.getLongExtra(WELL_AT, 0);
        if (RunWatch.isWatching()) {
            store.setHeld(still);
            PendingResult open = goAsync(); // As long as this is open, the phone lets the app go on.
            new Thread(() -> {
                RunWatch.hurry(LOOK_MS);
                open.finish();
            }).start();
        } else if (store.wasWatching() && store.isOn("notify") && Results.areAllowed(context)) {
            store.setHeld(still);
            RunWatch.again(context, pc.id);
        }
    }
}

package app.okmanager.mobile;

import android.app.ActivityManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/**
 * Goes on watching a run after the user has left the app, and tells how it ended. Also when a plan is due that the PC
 * starts by itself. Only there while something runs or is about to. WatchAlarm helps it along where the phone holds it still.
 */
public final class RunWatch extends Service {
    private static final String PC = "pc", WHY = "why";
    /** The user has left the app during a run; a plan is due; the phone had ended the app while it was watching. */
    private static final int LEFT = 0, DUE = 1, AGAIN = 2;
    private static final long AGAIN_MS = 5000, GIVE_UP_MS = 20 * 60000, LONGEST_MS = 24 * 3600000, WRITTEN_DOWN_MS = 2 * 60000;
    /** How long to wait for a plan that is due. A PC that was woken for it needs a moment to come back to the network. */
    private static final long BEGINS_MS = 3 * 60000;
    /** From when on the notification says that the PC does not answer. Changing from Wi-Fi to mobile data takes less. */
    private static final long SILENT_MS = 20000;
    /** No step of the watch takes that long by itself: a request that gets no answer is given up after 46 seconds. */
    private static final long HELD_MS = 55000;
    private static final long PUT_OFF_MS = 10000;

    /** The PC to watch. Android insists that a service it was asked for does start, so one that is not needed any more ends itself. */
    private static volatile String wanted;
    private static volatile RunWatch current;

    private volatile boolean ended, waits; // For a plan that is due to begin.
    private String watched;
    private Line line;
    private PowerManager.WakeLock awake;

    private volatile long steppedAt;
    private long putOffAt;
    private final Object turning = new Object(); // Guards the two below.
    private int turns;
    private boolean hurried;

    /** Has to be called while the app is still in front. */
    static void start(Context context, String pc) {
        start(context, pc, LEFT);
    }

    /** A plan of this PC is due. Android allows a start from the background when an exact alarm asks for it. */
    static void expect(Context context, String pc) {
        start(context, pc, DUE);
    }

    /** The phone has ended the app during a watch, and an alarm has brought it back. */
    static void again(Context context, String pc) {
        start(context, pc, AGAIN);
    }

    private static void start(Context context, String pc, int why) {
        if (wanted == null) wanted = pc;
        try {
            context.startForegroundService(new Intent(context, RunWatch.class).putExtra(PC, pc).putExtra(WHY, why));
        } catch (IllegalStateException refused) {
            wanted = null;
            if (why != LEFT) RunCheck.soon(context); // Otherwise it tells the result with its next look, some minutes later.
        }
    }

    static void stop(Context context) {
        WatchAlarm.cancel(context); // Also when the phone has ended the app: whoever opens it sees the run there.
        if (wanted == null) return;
        wanted = null;
        context.startService(new Intent(context, RunWatch.class));
    }

    static boolean isWatching() {
        return wanted != null;
    }

    static boolean isWatching(String pc) {
        return pc.equals(wanted);
    }

    /** Whether the phone has ended the app while it was watching a run. Then nobody could tell the result. */
    static boolean wasCutOff(Store store) {
        return wanted == null && store.wasWatching();
    }

    /** How long the phone has been holding the watch still, in ms; 0 while it goes on. */
    static long heldFor() {
        RunWatch watch = current;
        long still = watch == null ? 0 : SystemClock.elapsedRealtime() - watch.steppedAt;
        return still > HELD_MS ? still : 0;
    }

    /** Whether Android leaves the app alone in the background. Many makers have another list of their own, and do not tell. */
    static boolean mayStay(Context context) {
        return context.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(context.getPackageName())
                && (Build.VERSION.SDK_INT < 28 || !context.getSystemService(ActivityManager.class).isBackgroundRestricted());
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Store store = new Store(this);
        Results results = new Results(this, store);
        Store.Pc pc = intent == null ? null : store.find(String.valueOf(intent.getStringExtra(PC)));
        int why = intent == null ? LEFT : intent.getIntExtra(WHY, LEFT);
        try {
            Notification first = why == DUE && pc != null && line == null ? results.due(pc) : results.watching(pc != null ? pc : new Store.Pc("", "PC", "", "", "", 0), null);
            if (Build.VERSION.SDK_INT >= 34) startForeground(Results.WATCHING, first, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(Results.WATCHING, first);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
        if (wanted == null || pc == null) {
            stopSelf(startId); // Not when another start is already on its way.
        } else if (line != null) {
            if (why == DUE && pc.id.equals(watched)) waits = true;
            else if (why == DUE) RunCheck.soon(this); // One PC is watched at a time.
        } else {
            waits = why == DUE;
            watched = pc.id;
            store.setWatching(true);
            line = new Line(pc.address, pc.key, store.language());
            // Without this the phone would sleep through the answer of the PC.
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ok-mobile:run");
            awake.acquire(LONGEST_MS);
            steppedAt = SystemClock.elapsedRealtime();
            current = this;
            // What was running when the user left the app has been seen there.
            new Thread(() -> watch(pc, store, results, why == LEFT)).start();
        }
        return START_NOT_STICKY;
    }

    private void watch(Store.Pc pc, Store store, Results results, boolean seen) {
        NotificationManager notifications = getSystemService(NotificationManager.class);
        String after = "";
        long lostAt = 0, idleAt = 0;
        while (!ended) {
            turn();
            step(store);
            try {
                JSONObject reply = line.ask("GET", "/v1/state?after=" + Uri.encode(after), null, Line.NEWS_MS);
                step(store);
                lostAt = 0;
                if (!reply.optBoolean("ok")) break; // The PC does not know this phone any more.
                after = reply.getString("rev");
                JSONObject snapshot = reply.optJSONObject("snapshot"); // Null when nothing has changed.
                if (ended) break;
                if (snapshot != null) PlanAlarm.hear(this, store, pc.id, reply);
                if (snapshot != null && Results.isRunning(snapshot)) {
                    idleAt = 0;
                    waits = false;
                    results.begin(pc, snapshot, !seen);
                    seen = false;
                    notifications.notify(Results.WATCHING, results.watching(pc, snapshot));
                } else if (snapshot != null || idleAt != 0) {
                    // The PC writes a run down only a moment after it has ended, and reports that as another change.
                    if (results.tell(pc, line) && !waits) break;
                    long now = SystemClock.elapsedRealtime();
                    if (idleAt == 0) idleAt = now;
                    else if (now - idleAt > (waits ? BEGINS_MS : WRITTEN_DOWN_MS)) break;
                }
            } catch (IOException | JSONException broken) {
                step(store);
                if (ended) break;
                after = ""; // The next answer has to say everything: the notification may be about something else by then.
                long now = SystemClock.elapsedRealtime();
                if (lostAt == 0) lostAt = now;
                if (now - lostAt > (waits ? BEGINS_MS : GIVE_UP_MS)) {
                    if (waits) results.missed(pc);
                    else results.lost(pc);
                    break;
                }
                if (!waits && now - lostAt > SILENT_MS) notifications.notify(Results.WATCHING, results.silent(pc));
                pause();
            }
        }
        if (!ended) { // Otherwise another watch may have begun since.
            wanted = null;
            stopSelf();
        }
        turn();
    }

    /** Between any two steps of the watch. A long time since the last one means that the phone has held the app still. */
    private void step(Store store) {
        long now = SystemClock.elapsedRealtime(), still = now - steppedAt;
        if (still > HELD_MS && wanted != null) store.setHeld(still);
        steppedAt = now;
        if (now - putOffAt > PUT_OFF_MS) {
            putOffAt = now;
            WatchAlarm.putOff(this, watched);
        }
    }

    private void turn() {
        synchronized (turning) {
            turns++;
            turning.notifyAll();
        }
    }

    /** Before the PC is tried again, unless somebody is in a hurry. */
    private void pause() {
        synchronized (turning) {
            try {
                if (!hurried) turning.wait(AGAIN_MS);
            } catch (InterruptedException nobodyDoesThat) {
                Thread.currentThread().interrupt();
            }
            hurried = false;
        }
    }

    /**
     * Asks the PC once more right now: its last answer may have got lost while the phone held the app still. Comes back when
     * that is done, or after `patience` ms.
     */
    static void hurry(long patience) {
        RunWatch watch = current;
        if (watch == null) return;
        long end = SystemClock.elapsedRealtime() + patience;
        synchronized (watch.turning) {
            watch.hurried = true;
            watch.turning.notifyAll();
        }
        watch.line.cut();
        synchronized (watch.turning) {
            // The turn that was cut short ends, and the next one goes all the way.
            int whole = watch.turns + 2;
            try {
                for (long left; watch.turns < whole && wanted != null && (left = end - SystemClock.elapsedRealtime()) > 0; ) watch.turning.wait(left);
            } catch (InterruptedException nobodyDoesThat) {
                Thread.currentThread().interrupt();
            }
        }
    }

    @Override
    public void onDestroy() {
        ended = true;
        if (current == this) current = null;
        if (line != null) {
            new Store(this).setWatching(false);
            WatchAlarm.cancel(this);
            line.cut();
        }
        if (awake != null && awake.isHeld()) awake.release();
        super.onDestroy();
    }
}

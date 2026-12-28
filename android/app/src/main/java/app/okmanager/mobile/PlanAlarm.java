package app.okmanager.mobile;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONException;
import org.json.JSONObject;

import java.time.OffsetDateTime;

/**
 * Wakes the app when a PC is about to start a plan by itself. Nobody can call the phone, so it has to remember when that
 * will be, and look in time to tell the start and the result at once.
 */
public final class PlanAlarm extends BroadcastReceiver {
    private static final String PC = "pc";
    private static final long AFTER_MS = 2000, SAME_MS = 3000, LATE_MS = 5 * 60000;

    /** Takes over what a PC says about its next plan. @param reply Its answer to /v1/state, with a snapshot. */
    static void hear(Context context, Store store, String pc, JSONObject reply) throws JSONException {
        JSONObject schedule = reply.getJSONObject("snapshot").optJSONObject("schedule");
        if (schedule == null || schedule.isNull("nextAt")) {
            set(context, store, pc, 0, "");
            return;
        }
        long ahead = millis(reply.getString("time")) - System.currentTimeMillis(); // The two clocks can differ by minutes.
        set(context, store, pc, millis(schedule.getString("nextAt")) - ahead, Results.join(schedule.getJSONArray("nextPlans")));
    }

    private static long millis(String time) {
        return OffsetDateTime.parse(time).toInstant().toEpochMilli();
    }

    /** @param at When the next plan starts, by this phone's clock; 0 when the PC starts none by itself. */
    static void set(Context context, Store store, String pc, long at, String plans) {
        // Every state says it again, and the clocks are only compared to the second.
        if (Math.abs(at - store.next(pc)) < SAME_MS && plans.equals(store.nextPlans(pc))) return;
        store.setNext(pc, at, plans);
        arm(context, store, pc);
    }

    /** Ending the app by force and restarting the phone also end its alarms. Also for when the user has changed the switch. */
    static void renew(Context context, Store store) {
        for (Store.Pc pc : store.pcs()) arm(context, store, pc.id);
    }

    /** Whether a plan was due and its alarm never came: the phone has ended the app, its alarms included. True only once. */
    static boolean wasMissed(Store store) {
        long now = System.currentTimeMillis(), woken = store.woken();
        boolean missed = false;
        for (Store.Pc pc : store.pcs()) {
            long at = store.next(pc.id);
            missed |= at > 0 && at + LATE_MS < now && woken < at;
        }
        if (missed) store.setWoken(now);
        return missed && store.isOn("notify");
    }

    private static void arm(Context context, Store store, String pc) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent wake = PendingIntent.getBroadcast(context, pc.hashCode(), new Intent(context, PlanAlarm.class).putExtra(PC, pc),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        long at = store.next(pc);
        if (at < System.currentTimeMillis() || !store.isOn("notify")) alarms.cancel(wake);
        else exactly(alarms, AlarmManager.RTC_WAKEUP, at + AFTER_MS, wake);
    }

    /** At that very time where Android allows it, also while the phone sleeps. */
    static void exactly(AlarmManager alarms, int clock, long at, PendingIntent wake) {
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(clock, at, wake);
        else alarms.setAndAllowWhileIdle(clock, at, wake);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Store store = new Store(context);
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            renew(context, store);
            return;
        }
        store.setWoken(System.currentTimeMillis());
        Store.Pc pc = store.find(String.valueOf(intent.getStringExtra(PC)));
        // Whoever has the app open sees the plan start there.
        if (pc != null && store.isOn("notify") && !MainActivity.isInFront()) RunWatch.expect(context, pc.id);
    }
}

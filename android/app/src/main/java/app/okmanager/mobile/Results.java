package app.okmanager.mobile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Notifications: what a PC has started by itself, what is running, and how it ended. */
final class Results {
    static final int WATCHING = 1;
    private static final int ENDED = 2, BEGUN = 3, TRIED = 4;
    private static final int MOST = 5;
    private static final long TRY_MS = 20000;
    private static final String NOW = "now", STARTS = "starts", RESULTS = "done", BEFORE_0_5_1 = "results";

    /** What a PC calls a run that a plan has started at its time: the plan, and the day and time it was due. */
    private static final Pattern TIMED = Pattern.compile("(.+) · \\d\\d-\\d\\d \\d\\d:\\d\\d");
    /** Between several of them, which were missed and are caught up together. */
    private static final Pattern NEXT = Pattern.compile("(?<= · \\d\\d-\\d\\d \\d\\d:\\d\\d) / ");

    /** The PC says this in front of every reason. */
    private static final Pattern PREFIX = Pattern.compile("脚本报告任务失败(，已结束脚本)?：");

    private final Context context, words;
    private final Store store;
    private final NotificationManager notifications;

    Results(Context context, Store store) {
        this.context = context;
        this.store = store;
        words = store.speaking(context);
        notifications = context.getSystemService(NotificationManager.class);
        // Doing this again only brings the names into the current language.
        notifications.createNotificationChannel(new NotificationChannel(NOW, words.getString(R.string.channel_now), NotificationManager.IMPORTANCE_LOW));
        // Shown on top of what is on the screen: while a run goes on, that is often the PC itself, over remote desktop.
        for (NotificationChannel loud : List.of(new NotificationChannel(STARTS, words.getString(R.string.channel_starts), NotificationManager.IMPORTANCE_HIGH),
                new NotificationChannel(RESULTS, words.getString(R.string.channel_results), NotificationManager.IMPORTANCE_HIGH))) {
            loud.enableVibration(true);
            notifications.createNotificationChannel(loud);
        }
        notifications.deleteNotificationChannel(BEFORE_0_5_1); // How loud a channel is cannot be changed later.
    }

    /** The user can take that back in the system settings at any time. */
    static boolean areAllowed(Context context) {
        return context.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }

    /** Whether results may pop up on top of the screen, as far as Android knows. Many makers have a switch of their own, and do not tell. */
    static boolean mayPopUp(Context context) {
        NotificationChannel results = context.getSystemService(NotificationManager.class).getNotificationChannel(RESULTS);
        return results == null || results.getImportance() >= NotificationManager.IMPORTANCE_HIGH;
    }

    /** Whether the user does not want to be disturbed right now. */
    static boolean areQuiet(Context context) {
        return context.getSystemService(NotificationManager.class).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL;
    }

    /** Whether anything runs in this state of the PC. */
    static boolean isRunning(JSONObject snapshot) throws JSONException {
        return !snapshot.getJSONObject("queue").getString("state").equals("idle") || !active(snapshot).isEmpty();
    }

    private static List<JSONObject> active(JSONObject snapshot) throws JSONException {
        List<JSONObject> active = new ArrayList<>();
        JSONArray projects = snapshot.getJSONArray("projects");
        for (int i = 0; i < projects.length(); i++) {
            String state = projects.getJSONObject(i).getString("runState");
            if (state.equals("Running") || state.equals("Stopping")) active.add(projects.getJSONObject(i));
        }
        return active;
    }

    /** The notification that stays while a run is watched. @param snapshot Null before the PC has said anything. */
    Notification watching(Store.Pc pc, JSONObject snapshot) throws JSONException {
        String title = words.getString(R.string.watching, pc.title()), text = "";
        if (snapshot != null) {
            List<JSONObject> active = active(snapshot);
            if (active.size() == 1) title = words.getString(R.string.running_one, active.get(0).getString("title"));
            else if (active.size() > 1) title = words.getString(R.string.running_many, active.size());

            List<String> parts = new ArrayList<>();
            if (active.size() == 1 && !active.get(0).isNull("runningTask")) parts.add(active.get(0).getString("runningTask"));
            JSONArray items = snapshot.getJSONObject("queue").optJSONArray("items"); // An older OK-Manager does not say.
            if (items != null && items.length() > 1) {
                int done = 0;
                for (int i = 0; i < items.length(); i++) if (List.of("Succeeded", "Failed", "Cancelled").contains(items.getJSONObject(i).getString("state"))) done++;
                parts.add(words.getString(R.string.progress, done, items.length()));
            }
            text = String.join(" · ", parts);
        }
        return ongoing(pc, title, text);
    }

    /** The same while a plan is due and the PC has not started it yet. */
    Notification due(Store.Pc pc) {
        return ongoing(pc, words.getString(R.string.plan_due, store.nextPlans(pc.id)), words.getString(R.string.plan_due_text));
    }

    /** The same while the PC does not answer: nobody knows whether anything still runs. */
    Notification silent(Store.Pc pc) {
        return ongoing(pc, words.getString(R.string.no_answer, pc.title()), words.getString(R.string.trying_again));
    }

    private Notification ongoing(Store.Pc pc, String title, String text) {
        Notification.Builder made = new Notification.Builder(context, NOW).setSmallIcon(R.drawable.notify).setColor(context.getColor(R.color.accent)).setContentTitle(title).setContentText(text)
                .setOngoing(true).setOnlyAlertOnce(true).setShowWhen(false).setCategory(Notification.CATEGORY_PROGRESS).setContentIntent(opens(pc, MainActivity.SHOW_RUN));
        // Whoever leaves the app should see at once that the run is still being watched. Android would wait ten seconds.
        if (Build.VERSION.SDK_INT >= 31) made.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return made.build();
    }

    /** Tells that a plan has started by itself; each time only once. What the user has started needs no telling. */
    void begin(Store.Pc pc, JSONObject snapshot, boolean aloud) throws JSONException {
        JSONObject queue = snapshot.getJSONObject("queue");
        String run = queue.isNull("label") ? "" : queue.getString("label");
        List<String> plans = new ArrayList<>();
        for (String part : NEXT.split(run)) {
            Matcher plan = TIMED.matcher(part);
            if (!plan.matches()) return;
            plans.add(plan.group(1));
        }
        if (!store.isNewStart(pc.id, run) || !aloud) return;

        JSONArray items = queue.optJSONArray("items"), projects = snapshot.getJSONArray("projects");
        List<String> what = new ArrayList<>();
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            for (int j = 0; j < projects.length(); j++) {
                JSONObject project = projects.getJSONObject(j);
                if (!project.getString("id").equals(item.getString("id"))) continue;
                JSONObject tasks = project.optJSONObject("tasks"), task = tasks == null ? null : tasks.optJSONObject(item.getString("key"));
                what.add(task == null || !project.optBoolean("canPickTask") ? project.getString("title") : words.getString(R.string.task_of, project.getString("title"), task.getString("label")));
            }
        }
        send(pc.id, BEGUN, message(pc, STARTS, words.getString(R.string.plan_begun, String.join("、", plans)), String.join("、", what), MainActivity.SHOW_RUN).build());
    }

    /** Asks the PC which runs have ended since the user last saw it, and tells them. False when there are none. */
    boolean tell(Store.Pc pc, Line line) throws IOException, JSONException {
        JSONObject reply = line.ask("POST", "/v1/command", new JSONObject().put("cmd", "getRuns"), Line.ANSWER_MS);
        JSONArray runs = reply.optJSONArray("runs"); // Newest first.
        if (runs == null) return false;
        long seen = store.find(pc.id) == null ? Long.MAX_VALUE : store.find(pc.id).seen, newest = seen;
        for (int i = Math.min(runs.length(), MOST) - 1; i >= 0; i--) {
            JSONObject run = runs.getJSONObject(i);
            long ended = OffsetDateTime.parse(run.getString("endedAt")).toInstant().toEpochMilli();
            if (ended <= seen) continue;
            newest = Math.max(newest, ended);
            send(run.getString("id"), ENDED, ended(pc, run, ended));
        }
        if (newest > seen) notifications.cancel(pc.id, BEGUN); // The result says more.
        store.sawUntil(pc.id, newest);
        return newest > seen;
    }

    private Notification ended(Store.Pc pc, JSONObject run, long when) throws JSONException {
        JSONArray items = run.getJSONArray("items");
        List<String> failed = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.getJSONObject(i);
            if (!item.getString("status").equals("Failed")) continue;
            String why = item.isNull("error") ? "" : PREFIX.matcher(item.getString("error")).replaceFirst("");
            failed.add(items.length() == 1 || why.isEmpty() ? why : words.getString(R.string.reason, item.getString("title"), why));
        }

        String title, text = String.join("\n", failed), outcome = run.getString("outcome");
        if (!run.getBoolean("queue") && items.length() == 1) {
            JSONObject only = items.getJSONObject(0);
            title = words.getString(outcome.equals("Succeeded") ? R.string.one_done : outcome.equals("Cancelled") ? R.string.one_stopped : R.string.one_failed, only.getString("title"));
            if (text.isEmpty() && !only.isNull("task")) text = only.getString("task");
        } else {
            JSONArray plans = run.optJSONArray("plans");
            // Some PCs cannot tell a plan from the queue, and say so with an empty list.
            String what = plans == null ? words.getString(R.string.the_queue) : plans.length() == 0 ? words.getString(R.string.some_queue)
                    : words.getString(R.string.the_plan, join(plans));
            title = outcome.equals("Succeeded") ? words.getString(R.string.run_done, what)
                    : outcome.equals("Cancelled") ? words.getString(R.string.run_stopped, what) : words.getString(R.string.run_failed, what, failed.size());
            if (outcome.equals("Succeeded")) text = words.getString(R.string.all_good, items.length());
        }
        return message(pc, RESULTS, title, text, MainActivity.SHOW_RESULTS).setWhen(when).setShowWhen(true).build();
    }

    static String join(JSONArray names) throws JSONException {
        List<String> all = new ArrayList<>();
        for (int i = 0; i < names.length(); i++) all.add(names.getString(i));
        return String.join("、", all);
    }

    /** The PC could not be reached any more while something was still running. */
    void lost(Store.Pc pc) {
        send(pc.id, ENDED, message(pc, RESULTS, words.getString(R.string.lost, pc.title()), words.getString(R.string.lost_text), MainActivity.SHOW_RESULTS).build());
    }

    /** The PC cannot be reached although a plan is due. */
    void missed(Store.Pc pc) {
        send(pc.id, BEGUN, message(pc, STARTS, words.getString(R.string.no_answer, pc.title()), words.getString(R.string.plan_missed_text, store.nextPlans(pc.id)), MainActivity.SHOW_RUN).build());
    }

    /** One to see whether this phone lets them pop up. It goes away by itself. */
    void tryOut() {
        String text = words.getString(R.string.try_text);
        notifications.notify(TRIED, new Notification.Builder(context, RESULTS).setSmallIcon(R.drawable.notify).setColor(context.getColor(R.color.accent))
                .setContentTitle(words.getString(R.string.try_title)).setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text)).setTimeoutAfter(TRY_MS).build());
    }

    /** The phone may show it, or keep it to itself. What was sent can be read in the app (web/src/sheets/notices.js). */
    private void send(String tag, int id, Notification made) {
        notifications.notify(tag, id, made);
        store.addTold(String.valueOf(made.extras.getCharSequence(Notification.EXTRA_TITLE)));
    }

    private Notification.Builder message(Store.Pc pc, String channel, String title, String text, String opens) {
        Notification.Builder made = new Notification.Builder(context, channel).setSmallIcon(R.drawable.notify).setColor(context.getColor(R.color.accent)).setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(opens(pc, opens));
        return store.pcs().size() > 1 ? made.setSubText(pc.title()) : made;
    }

    private PendingIntent opens(Store.Pc pc, String what) {
        Intent intent = new Intent(context, MainActivity.class).setAction(what).putExtra(MainActivity.PC, pc.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, pc.id.hashCode(), intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Whoever opens the app sees the results there. */
    static void clear(Context context) {
        context.getSystemService(NotificationManager.class).cancelAll();
    }
}

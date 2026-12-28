package app.okmanager.mobile;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/**
 * Looks now and then whether runs have ended that nobody was watching, and when each PC starts its next plan by itself: that
 * may have been changed on the PC.
 */
public final class RunCheck extends JobService {
    private static final int JOB = 1, JOB_SOON = 2;
    private static final long EVERY_MS = 15 * 60000; // Android allows no less, and may well take longer.

    static void schedule(Context context, boolean on) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (!on) jobs.cancel(JOB);
        else if (jobs.getPendingJob(JOB) == null) {
            jobs.schedule(new JobInfo.Builder(JOB, new ComponentName(context, RunCheck.class)).setPeriodic(EVERY_MS)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        }
    }

    /** One look right away, for when the app may not watch. */
    static void soon(Context context) {
        context.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(JOB_SOON, new ComponentName(context, RunCheck.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(20000).setOverrideDeadline(60000).build());
    }

    @Override
    public boolean onStartJob(JobParameters job) {
        // Whoever has the app open sees the results there.
        if (MainActivity.isInFront()) return false;
        new Thread(() -> {
            Store store = new Store(this);
            Results results = new Results(this, store);
            for (Store.Pc pc : store.pcs()) {
                if (RunWatch.isWatching(pc.id)) continue;
                try {
                    Line line = new Line(pc.address, pc.key, store.language());
                    JSONObject state = line.ask("GET", "/v1/state?after=", null, Line.ANSWER_MS);
                    if (state.optBoolean("ok")) {
                        PlanAlarm.hear(this, store, pc.id, state);
                        results.begin(pc, state.getJSONObject("snapshot"), true);
                    }
                    results.tell(pc, line);
                } catch (IOException | JSONException away) {
                    // The next look is not far away.
                }
            }
            jobFinished(job, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters job) {
        return false;
    }
}

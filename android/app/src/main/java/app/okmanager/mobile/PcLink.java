package app.okmanager.mobile;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/**
 * Answers the page (web/src/pc/link.js): goes to the PCs for it, and keeps what the app has to remember. Every answer is JSON
 * with "ok", also when nothing was reached; "why" then names the reason, and the page has the words for it. The page never
 * sees a key, and a request only ever goes to a PC the user has paired, or is pairing.
 */
final class PcLink {
    private static final int WORK_MS = 75000; // Reading a project's settings takes a while. The page itself gives up sooner on everything else.
    private static final int LOOK_MS = 4000;
    private static final String SOURCE = "https://github.com/HouV001/ok-mobile";
    private static final List<String> LANGUAGES = List.of("system", "zh-Hans", "zh-Hant", "en"), THEMES = List.of("system", "light", "dark");

    /** What takes the activity. Called on any thread. */
    interface Host {
        /** Asks the user, if they have not been asked before, and waits for the answer. */
        boolean mayNotify();

        /** The user chose something that changes the window. */
        void chosen();

        /** @param offset How far the PC's clock is ahead of the phone's, in milliseconds; null while it is not connected. */
        void busy(String pc, boolean on, Long offset);

        boolean open(Uri address);

        /** @param what What is to be allowed there: "pop" up, "stay" in the background, use the "battery" for that, or "start" by itself. */
        void openSettings(String what);

        /** Whether the phone ended the app while it was watching a run or before a plan was due, or held it still for long. True only once. */
        boolean wasCutOff();
    }

    private final Context context;
    private final Store store;
    private final Host host;

    PcLink(Context context, Store store, Host host) {
        this.context = context.getApplicationContext();
        this.store = store;
        this.host = host;
    }

    /** Comes back at once: requests are taken one after the other, so waiting here would hold up all of them. */
    InputStream answer(String what, String body) {
        return new Later(() -> {
            try {
                return ask(what, body == null ? new JSONObject() : new JSONObject(Uri.decode(body)));
            } catch (Line.NoTailscale off) {
                return refuse("vpn");
            } catch (ConnectException refused) {
                return refuse("refused");
            } catch (IOException | JSONException broken) {
                return refuse("silent");
            }
        });
    }

    private byte[] ask(String what, JSONObject body) throws IOException, JSONException {
        switch (what) {
            case "who":
                return who();
            case "pair":
                return pair(body.getString("address"), body.getString("code"));
            case "use":
                store.use(pc(body).id);
                return done();
            case "edit":
                return edit(pc(body), body);
            case "forget":
                return forget(pc(body));
            case "check":
                return check(pc(body));
            case "state":
                return line(pc(body)).call("GET", "/v1/state?after=" + Uri.encode(body.getString("after")), null, Line.NEWS_MS);
            case "command":
                return line(pc(body)).call("POST", "/v1/command", body.getJSONObject("command"), WORK_MS);
            case "set":
                return set(body);
            case "busy":
                if (body.has("next")) PlanAlarm.set(context, store, body.getString("pc"), body.isNull("next") ? 0 : body.getLong("next"), body.getString("plans"));
                host.busy(body.isNull("pc") ? null : body.getString("pc"), body.getBoolean("on"), body.isNull("offset") ? null : body.getLong("offset"));
                return done();
            case "network":
                return bytes(ok().put("metered", context.getSystemService(ConnectivityManager.class).isActiveNetworkMetered()));
            case "notices":
                return bytes(notices());
            case "try":
                new Results(context, store).tryOut();
                return done();
            case "permissions":
                host.openSettings(body.getString("for"));
                return done();
            case "open":
                // The download page of a paired PC; the page cannot name another address. A PC that has the whole page for
                // browsers there goes on to the download when it sees the end, and an older one does not mind it.
                return host.open(Uri.parse("http://" + pc(body).address + ":" + Line.PORT + "/#app")) ? done() : refuse("browser");
            case "source":
                return host.open(Uri.parse(SOURCE)) ? done() : refuse("browser");
            default:
                return refuse(what);
        }
    }

    private byte[] who() throws JSONException {
        JSONArray pcs = new JSONArray();
        for (Store.Pc pc : store.pcs()) pcs.put(pc.forPage());
        JSONObject app = new JSONObject();
        try {
            PackageInfo own = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            app.put("version", own.versionName);
        } catch (PackageManager.NameNotFoundException impossible) {
            // It is this app.
        }
        JSONObject prefs = store.prefs();
        if (prefs.optBoolean("notify") && !Results.areAllowed(context)) prefs.put("notify", false);
        return bytes(ok().put("pcs", pcs).put("pc", store.current()).put("prefs", prefs).put("app", app).put("cutOff", host.wasCutOff()));
    }

    private Store.Pc pc(JSONObject body) throws IOException, JSONException {
        Store.Pc pc = store.find(body.getString("pc"));
        if (pc == null) throw new IOException("not paired");
        return pc;
    }

    private Line line(Store.Pc pc) {
        return new Line(pc.address, pc.key, store.language());
    }

    // ---- PCs ----

    private byte[] pair(String address, String code) throws IOException, JSONException {
        if (!Line.isAddress(address)) return refuse("address");
        JSONObject answer = new Line(address, null, store.language()).ask("POST", "/v1/pair",
                new JSONObject().put("code", code).put("name", phoneName()).put("phone", store.phone()), Line.ANSWER_MS);
        if (!answer.getBoolean("ok")) return bytes(answer);
        Store.Pc before = store.at(address);
        Store.Pc pc = new Store.Pc(before == null ? Store.newId() : before.id, answer.getString("name"), before == null ? "" : before.label,
                address, answer.getString("key"), System.currentTimeMillis());
        store.put(pc);
        store.use(pc.id);
        return bytes(ok().put("pc", pc.forPage()));
    }

    private String phoneName() {
        String name = Settings.Global.getString(context.getContentResolver(), Settings.Global.DEVICE_NAME);
        return name == null || name.isEmpty() ? Build.MODEL : name;
    }

    /** A new address is only taken when the PC answers there and knows this phone. */
    private byte[] edit(Store.Pc pc, JSONObject body) throws IOException, JSONException {
        String address = body.optString("address", pc.address);
        if (!address.equals(pc.address)) {
            if (!Line.isAddress(address)) return refuse("address");
            JSONObject answer = new Line(address, pc.key, store.language()).ask("GET", "/v1/state?after=", null, Line.ANSWER_MS);
            if (!answer.optBoolean("ok")) return refuse("stranger");
        }
        Store.Pc changed = new Store.Pc(pc.id, body.optString("name", pc.name), body.optString("label", pc.label), address, pc.key, pc.seen);
        store.put(changed);
        return bytes(ok().put("pc", changed.forPage()));
    }

    private byte[] forget(Store.Pc pc) throws JSONException {
        PlanAlarm.set(context, store, pc.id, 0, "");
        store.remove(pc.id);
        // The PC crosses this phone off its list, if it can be reached. Nobody has to wait for that.
        new Thread(() -> {
            try {
                line(pc).call("POST", "/v1/leave", new JSONObject(), LOOK_MS);
            } catch (IOException away) {
                // Then it stays on the PC's list until the user removes it there.
            }
        }).start();
        return done();
    }

    private byte[] check(Store.Pc pc) throws IOException, JSONException {
        JSONObject answer = line(pc).ask("GET", "/v1/state?after=", null, LOOK_MS);
        return bytes(new JSONObject().put("ok", answer.optBoolean("ok")).put("forgotten", answer.optBoolean("forgotten")));
    }

    /** What the phone lets notifications do, as far as it says, and what became of the last ones (web/src/logic/view-notices.js). */
    private JSONObject notices() throws JSONException {
        JSONObject held = store.held();
        return ok().put("shown", Results.areAllowed(context)).put("pops", Results.mayPopUp(context)).put("quiet", Results.areQuiet(context)).put("stays", RunWatch.mayStay(context))
                .put("maker", Build.MANUFACTURER.toLowerCase(Locale.ROOT)).put("held", held == null ? JSONObject.NULL : held).put("told", store.told());
    }

    // ---- What the user chose ----

    private byte[] set(JSONObject body) throws JSONException {
        for (Iterator<String> keys = body.keys(); keys.hasNext(); ) {
            String key = keys.next();
            Object value = body.get(key);
            boolean known = key.equals("language") ? LANGUAGES.contains(value) : key.equals("theme") ? THEMES.contains(value)
                    : List.of("notify", "awake", "sparing", "asked").contains(key) && value instanceof Boolean;
            if (!known) return refuse(key);
            if (key.equals("notify")) {
                if (value.equals(true) && !host.mayNotify()) return refuse("denied");
                RunCheck.schedule(context, value.equals(true));
            }
            store.set(key, value);
            if (key.equals("notify")) PlanAlarm.renew(context, store);
        }
        host.chosen();
        return done();
    }

    // ---- Answers ----

    private static JSONObject ok() throws JSONException {
        return new JSONObject().put("ok", true);
    }

    private static byte[] done() throws JSONException {
        return bytes(ok());
    }

    private static byte[] refuse(String why) throws JSONException {
        return bytes(new JSONObject().put("ok", false).put("why", why));
    }

    private static byte[] bytes(JSONObject json) {
        return json.toString().getBytes(StandardCharsets.UTF_8);
    }

    private interface Work {
        byte[] result() throws JSONException;
    }

    /** Does the work when it is first read from, on the thread that reads. */
    private static final class Later extends InputStream {
        private final Work work;
        private ByteArrayInputStream done;

        Later(Work work) {
            this.work = work;
        }

        private ByteArrayInputStream done() throws IOException {
            if (done == null) {
                try {
                    done = new ByteArrayInputStream(work.result());
                } catch (JSONException impossible) {
                    throw new IOException(impossible);
                }
            }
            return done;
        }

        @Override
        public int read() throws IOException {
            return done().read();
        }

        @Override
        public int read(byte[] into, int from, int length) throws IOException {
            return done().read(into, from, length);
        }
    }
}

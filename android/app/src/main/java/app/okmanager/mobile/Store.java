package app.okmanager.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.Resources;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** What the app remembers: the paired PCs with their keys, and what the user chose for the app. For any thread. */
final class Store {
    /** One paired PC. The label is the user's own name for it. */
    static final class Pc {
        final String id, name, label, address, key;
        /** Runs that ended before this have been seen; in milliseconds, by the PC's clock. */
        final long seen;

        Pc(String id, String name, String label, String address, String key, long seen) {
            this.id = id;
            this.name = name;
            this.label = label;
            this.address = address;
            this.key = key;
            this.seen = seen;
        }

        String title() {
            return !label.isEmpty() ? label : !name.isEmpty() ? name : address;
        }

        /** Without the key: the page never gets to see it. */
        JSONObject forPage() throws JSONException {
            return new JSONObject().put("id", id).put("name", name).put("label", label).put("address", address);
        }
    }

    private static final Object LOCK = new Object();
    private static final String PCS = "pcs", CURRENT = "current", PREFS = "prefs", WATCHING = "watching", NEXT = "next:", PLANS = "plans:", BEGUN = "begun:", WOKEN = "woken",
            TOLD = "told", HELD = "held", HELD_LONG = "heldLong";
    private static final int MOST_TOLD = 10;
    /** Whatever ended meanwhile was told notably late. */
    private static final long LONG_MS = 2 * 60000;

    private final SharedPreferences saved;

    Store(Context context) {
        saved = context.getApplicationContext().getSharedPreferences("pc", Context.MODE_PRIVATE);
        synchronized (LOCK) {
            // Up to 0.4 there was only one PC.
            if (!saved.contains("key")) return;
            Pc only = new Pc(newId(), saved.getString("name", ""), "", saved.getString("address", ""), saved.getString("key", ""), System.currentTimeMillis());
            write(List.of(only), saved.edit().remove("key").remove("name").remove("address").putString(CURRENT, only.id));
        }
    }

    static String newId() {
        return UUID.randomUUID().toString();
    }

    // ---- PCs ----

    List<Pc> pcs() {
        synchronized (LOCK) {
            List<Pc> all = new ArrayList<>();
            try {
                JSONArray list = new JSONArray(saved.getString(PCS, "[]"));
                for (int i = 0; i < list.length(); i++) {
                    JSONObject o = list.getJSONObject(i);
                    all.add(new Pc(o.getString("id"), o.getString("name"), o.getString("label"), o.getString("address"), o.getString("key"), o.getLong("seen")));
                }
            } catch (JSONException impossible) {
                throw new IllegalStateException(impossible); // Only this class writes it.
            }
            return all;
        }
    }

    private void write(List<Pc> all, SharedPreferences.Editor change) {
        JSONArray list = new JSONArray();
        try {
            for (Pc pc : all) list.put(pc.forPage().put("key", pc.key).put("seen", pc.seen));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
        change.putString(PCS, list.toString()).apply();
    }

    Pc find(String id) {
        for (Pc pc : pcs()) if (pc.id.equals(id)) return pc;
        return null;
    }

    /** The PC that already has this address. */
    Pc at(String address) {
        for (Pc pc : pcs()) if (pc.address.equals(address)) return pc;
        return null;
    }

    String current() {
        return saved.getString(CURRENT, "");
    }

    void use(String id) {
        saved.edit().putString(CURRENT, id).apply();
    }

    /** Adds a PC, or replaces the one with the same id. */
    void put(Pc pc) {
        synchronized (LOCK) {
            List<Pc> all = pcs();
            int i = 0;
            while (i < all.size() && !all.get(i).id.equals(pc.id)) i++;
            if (i < all.size()) all.set(i, pc);
            else all.add(pc);
            write(all, saved.edit());
        }
    }

    void remove(String id) {
        synchronized (LOCK) {
            List<Pc> all = pcs();
            all.removeIf(pc -> pc.id.equals(id));
            write(all, saved.edit().remove(NEXT + id).remove(PLANS + id).remove(BEGUN + id).remove(TOLD));
        }
    }

    // ---- Plans that a PC starts by itself ----

    /** When the next one starts, by this phone's clock, and its name; 0 for none. */
    void setNext(String pc, long at, String plans) {
        saved.edit().putLong(NEXT + pc, at).putString(PLANS + pc, plans).apply();
    }

    long next(String pc) {
        return saved.getLong(NEXT + pc, 0);
    }

    String nextPlans(String pc) {
        return saved.getString(PLANS + pc, "");
    }

    /** When an alarm for a plan has last come through. */
    void setWoken(long at) {
        saved.edit().putLong(WOKEN, at).apply();
    }

    long woken() {
        return saved.getLong(WOKEN, 0);
    }

    /** Whether this start is still to be told; false from the second time on. @param run The plan with its date and time. */
    boolean isNewStart(String pc, String run) {
        synchronized (LOCK) {
            if (run.equals(saved.getString(BEGUN + pc, ""))) return false;
            saved.edit().putString(BEGUN + pc, run).apply();
            return true;
        }
    }

    /** What ended up to this moment does not have to be told any more. */
    void sawUntil(String id, long time) {
        synchronized (LOCK) {
            Pc pc = find(id);
            if (pc != null && time > pc.seen) put(new Pc(pc.id, pc.name, pc.label, pc.address, pc.key, time));
        }
    }

    /** Whether a run is being watched. Written at once: the phone may end the app at any moment. */
    void setWatching(boolean on) {
        if (on) saved.edit().putBoolean(WATCHING, true).commit();
        else saved.edit().remove(WATCHING).commit();
    }

    boolean wasWatching() {
        return saved.getBoolean(WATCHING, false);
    }

    // ---- What became of the notifications, for whoever wonders where they are ----

    /** Keeps the title of one that was sent. */
    void addTold(String title) {
        synchronized (LOCK) {
            JSONArray before = told(), all = new JSONArray();
            try {
                all.put(new JSONObject().put("at", System.currentTimeMillis()).put("title", title));
                for (int i = 0; i < Math.min(before.length(), MOST_TOLD - 1); i++) all.put(before.get(i));
            } catch (JSONException impossible) {
                throw new IllegalStateException(impossible);
            }
            saved.edit().putString(TOLD, all.toString()).apply();
        }
    }

    /** The last ones, newest first: { at, title }. */
    JSONArray told() {
        try {
            return new JSONArray(saved.getString(TOLD, "[]"));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    /** The phone has held the app still for so many ms, although it was watching a run. */
    void setHeld(long ms) {
        SharedPreferences.Editor change = saved.edit().putString(HELD, System.currentTimeMillis() + " " + ms);
        if (ms > LONG_MS) change.putBoolean(HELD_LONG, true);
        change.apply();
    }

    /** When that was last noticed, and for how long it had been: { at, ms }. Null when it has never happened. */
    JSONObject held() throws JSONException {
        String[] parts = saved.getString(HELD, "").split(" ");
        return parts.length < 2 ? null : new JSONObject().put("at", Long.parseLong(parts[0])).put("ms", Long.parseLong(parts[1]));
    }

    /** Whether it was so long that the user should hear about it. True only once. */
    boolean wasHeldLong() {
        boolean was = saved.getBoolean(HELD_LONG, false);
        if (was) saved.edit().remove(HELD_LONG).apply();
        return was;
    }

    /** This phone's own id, so a PC can tell when the same phone pairs again. */
    String phone() {
        synchronized (LOCK) {
            String id = saved.getString("phone", "");
            if (id.isEmpty()) {
                id = newId();
                saved.edit().putString("phone", id).apply();
            }
            return id;
        }
    }

    // ---- What the user chose. The page knows the choices and their defaults (web/src/core/prefs.js) ----

    JSONObject prefs() {
        try {
            return new JSONObject(saved.getString(PREFS, "{}"));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    void set(String key, Object value) throws JSONException {
        synchronized (LOCK) {
            saved.edit().putString(PREFS, prefs().put(key, value).toString()).apply();
        }
    }

    boolean isOn(String key) {
        return prefs().optBoolean(key);
    }

    /** "light", "dark" or "system". */
    String theme() {
        return prefs().optString("theme", "system");
    }

    /** The language of the texts outside the page, by the same rule as web/src/core/i18n.js. */
    String language() {
        String chosen = prefs().optString("language", "system");
        if (!chosen.equals("system")) return chosen;
        Locale phone = Resources.getSystem().getConfiguration().getLocales().get(0);
        if (!phone.getLanguage().equals("zh")) return "en";
        return phone.toLanguageTag().matches("(?i).*(hant|tw|hk|mo).*") ? "zh-Hant" : "zh-Hans";
    }

    /** Gives the texts in that language. */
    Context speaking(Context context) {
        Configuration changed = new Configuration(context.getResources().getConfiguration());
        changed.setLocale(Locale.forLanguageTag(language()));
        return context.createConfigurationContext(changed);
    }
}

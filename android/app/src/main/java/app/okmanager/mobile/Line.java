package app.okmanager.mobile;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.Proxy;
import java.net.SocketException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.regex.Pattern;

/** One request after the other to one PC, over Tailscale only. */
final class Line {
    static final int PORT = 5181;
    static final int ANSWER_MS = 12000;
    static final int NEWS_MS = 40000; // The PC holds its answer back for up to 25 seconds, until something changes.
    private static final int CONNECT_MS = 6000;
    private static final int LARGEST = 4 << 20;

    /** 100.64.0.0/10, the range Tailscale takes its addresses from. */
    private static final Pattern TAILSCALE = Pattern.compile(
            "100\\.(6[4-9]|[7-9]\\d|1[01]\\d|12[0-7])(\\.(\\d|[1-9]\\d|1\\d\\d|2[0-4]\\d|25[0-5])){2}");

    static final class NoTailscale extends IOException {
    }

    private final String address, key, language;
    private volatile HttpURLConnection open;

    /** @param key Null for a PC that does not know this phone yet. */
    Line(String address, String key, String language) {
        this.address = address;
        this.key = key;
        this.language = language;
    }

    static boolean isAddress(String text) {
        return TAILSCALE.matcher(text).matches();
    }

    JSONObject ask(String method, String path, JSONObject body, int patience) throws IOException, JSONException {
        return new JSONObject(new String(call(method, path, body, patience), StandardCharsets.UTF_8));
    }

    byte[] call(String method, String path, JSONObject body, int patience) throws IOException {
        // Without Tailscale the same address belongs to strangers: mobile carriers give their customers this range, too.
        if (!tailscaleIsOn()) throw new NoTailscale();
        HttpURLConnection line = (HttpURLConnection) new URL("http", address, PORT, path).openConnection(Proxy.NO_PROXY);
        line.setConnectTimeout(Math.min(CONNECT_MS, patience));
        line.setReadTimeout(patience);
        line.setInstanceFollowRedirects(false);
        line.setUseCaches(false);
        line.setRequestMethod(method);
        line.setRequestProperty("Accept-Language", language);
        if (key != null) line.setRequestProperty("Authorization", "Bearer " + key);
        open = line;
        try {
            if (body != null) {
                line.setDoOutput(true);
                line.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = line.getOutputStream()) {
                    out.write(body.toString().getBytes(StandardCharsets.UTF_8));
                }
            }
            // Read to the end, so the same connection serves the next request.
            try (InputStream in = line.getResponseCode() < 400 ? line.getInputStream() : line.getErrorStream()) {
                return readAll(in);
            }
        } catch (IOException broken) {
            line.disconnect();
            throw broken;
        } finally {
            open = null;
        }
    }

    /** Ends a request that is still waiting for its answer. */
    void cut() {
        HttpURLConnection line = open;
        if (line != null) line.disconnect();
    }

    private static boolean tailscaleIsOn() {
        try {
            Enumeration<NetworkInterface> all = NetworkInterface.getNetworkInterfaces();
            if (all == null) return false;
            for (NetworkInterface network : Collections.list(all)) {
                if (!network.getName().startsWith("tun")) continue; // Android's name for every VPN
                for (InetAddress own : Collections.list(network.getInetAddresses())) {
                    if (isAddress(String.valueOf(own.getHostAddress()))) return true;
                }
            }
            return false;
        } catch (SocketException unknown) {
            return true; // Then the attempt itself has to show it.
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        if (in == null) return new byte[0];
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) >= 0; ) {
            all.write(part, 0, n);
            if (all.size() > LARGEST) throw new IOException("too much");
        }
        return all.toByteArray();
    }
}

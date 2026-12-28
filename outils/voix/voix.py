"""Commentaires de SHUKIK : Piper (voix fr_FR-siwis-medium, CC BY 4.0), puis un traitement « speaker de stade ».
uv run --no-project --with numpy --with scipy python outils/voix/voix.py <voix.onnx> [dossier de travail]     (piper et lame installés)"""
import sys, os, subprocess, wave
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

TEXTES = {
    'envoi': ["C'est parti !", "Coup d'envoi ! Le match commence.", "Et c'est parti pour le match !"],
    'but': ["But ! Quel but !", "But ! Magnifique !", "Et c'est au fond ! But !", "But ! Le gardien n'a rien pu faire !", "Quelle frappe ! But !"],
    'arret': ["Quel arrêt !", "Le gardien s'envole ! Arrêté !", "Superbe parade !", "Arrêt du gardien !"],
    'faute': ["Faute !", "L'arbitre siffle ! Faute !", "Il y a faute !"],
    'jaune': ["Carton jaune !", "L'arbitre sort le carton jaune."], 'rouge': ["Carton rouge !", "Carton rouge ! Quelle sanction !"],
    'horsjeu': ["Hors-jeu !", "Le drapeau est levé, hors-jeu !"], 'corner': ["Corner !", "Ballon détourné, corner !"],
    'penalty': ["Penalty !", "Penalty ! Quel moment !"], 'coupfranc': ["Coup franc !", "Coup franc, bien placé."],
    'mitemps': ["C'est la mi-temps."], 'fin': ["C'est terminé !"], 'victoire': ["Quelle victoire !", "C'est gagné ! Quel match !"],
}
VIF = {'but': .86, 'arret': .84, 'penalty': .88, 'rouge': .90, 'victoire': .88}


def traiter(x, r):
    x = x / max(1e-6, abs(x).max())
    a = np.where(abs(x) > .02)[0]; x = x[max(0, a[0] - int(.012 * r)):a[-1] + int(.05 * r)]
    x = sosfilt(butter(2, [170, 7600], 'band', fs=r, output='sos'), x); pres = sosfilt(butter(2, [1800, 4200], 'band', fs=r, output='sos'), x); x = x + .55 * pres
    # compression : enveloppe lissée, puis légère saturation
    e = sosfilt(butter(1, 14, fs=r, output='sos'), abs(x)); x = x / np.maximum(e / (e.max() + 1e-9), .12) ** .45; x = np.tanh(1.7 * x / abs(x).max())
    # écho court des tribunes
    n = int(.55 * r); h = np.random.default_rng(4).normal(size=n) * np.exp(-np.arange(n) / r * 9); h = sosfilt(butter(2, [400, 3200], 'band', fs=r, output='sos'), h); h[:int(.035 * r)] = 0
    for t, g in ((.068, .30), (.121, .20), (.187, .12)): h[int(t * r)] += g * abs(h).max() * 8
    w = fftconvolve(np.r_[x, np.zeros(int(.45 * r))], h)[:len(x) + int(.45 * r)]; y = np.r_[x, np.zeros(int(.45 * r))] + w / abs(w).max() * .20
    f = int(.2 * r); y[-f:] *= np.linspace(1, 0, f); y *= .13 / np.sqrt(np.mean(y[:len(x)] ** 2)); return y * min(1, .95 / abs(y).max())


if __name__ == '__main__':
    voix, T = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else '/tmp/shukik-voix'; os.makedirs(T, exist_ok=True); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/sons/voix'); os.makedirs(D, exist_ok=True)
    for n, L in TEXTES.items():
        for i, t in enumerate(L, 1):
            b = '%s/%s-%d' % (T, n, i); subprocess.run(['piper', '-m', voix, '-f', b + '.wav', '--length-scale', str(VIF.get(n, .92)), '--noise-scale', '.75', '--sentence-silence', '.06'], input=t.encode(), check=True, stderr=subprocess.DEVNULL)
            w = wave.open(b + '.wav'); r = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768; y = traiter(x, r)
            o = wave.open(b + '-t.wav', 'wb'); o.setnchannels(1); o.setsampwidth(2); o.setframerate(r); o.writeframes((y * 32767).astype(np.int16).tobytes()); o.close()
            subprocess.run(['lame', '--quiet', '-m', 'm', '-b', '48', b + '-t.wav', '%s/%s-%d.mp3' % (D, n, i)], check=True); print('%-10s %.1fs  %s' % (n + '-' + str(i), len(y) / r, t))

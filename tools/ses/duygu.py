"""Chatterbox Multilingual (MIT) ile duygulu konuşma üretir. uret.py bunu kullanır.
Model: huggingface.co/onnx-community/chatterbox-multilingual-ONNX (tokenizer.json ve onnx/: speech_encoder, embed_tokens, language_model_q4, conditional_decoder; 1,6 GB)
Kurulum: pip install onnxruntime 'tokenizers>=1' numpy soundfile"""
import unicodedata, numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
SR = 24000; BAS, SON = 6561, 6562


class Duygu:
    def __init__(self, d, cekirdek=6):
        o = ort.SessionOptions(); o.intra_op_num_threads = cekirdek; o.log_severity_level = 3
        ac = lambda n: ort.InferenceSession(f'{d}/onnx/{n}.onnx', o, providers=['CPUExecutionProvider'])
        self.kod, self.gom, self.dil, self.coz = map(ac, ('speech_encoder', 'embed_tokens', 'language_model_q4', 'conditional_decoder'))
        self.tok = Tokenizer.from_file(f'{d}/tokenizer.json').compile(); self.kisi = {}
        self.gecmis = [(i.name, i.shape[1], i.shape[3]) for i in self.dil.get_inputs() if i.name.startswith('past_key_values')]

    def tani(self, ad, x):
        """Örnek kaydı (24 kHz, tek kanal) konuşan kişi olarak kaydeder."""
        self.kisi[ad] = self.kod.run(None, {'audio_values': x[None].astype(np.float32)})

    def soyle(self, ad, soz, duygu=.7, isi=.7, tohum=0, enfazla=400):
        """(ses, bitti mi) döndürür. duygu .5 sakin, 1 ve üstü çok coşkulu."""
        r = np.random.default_rng(tohum); kos, istem, x_vec, oz = self.kisi[ad]
        ids = np.array([self.tok.encode('[tr]' + unicodedata.normalize('NFKD', soz.replace('I', 'ı').replace('İ', 'i').lower())).ids], np.int64)
        yer = np.where(ids >= BAS, 0, np.arange(ids.shape[1])[None] - 1).astype(np.int64); dy = np.array([duygu], np.float32)
        g = self.gom.run(None, {'input_ids': ids, 'position_ids': yer, 'exaggeration': dy})[0]; g = np.concatenate((kos, g), 1)
        gec = {n: np.zeros((1, h, 0, b), np.float32) for n, h, b in self.gecmis}; mask = np.ones(g.shape[:2], np.int64); cikan = []; bitti = False
        for i in range(enfazla):
            l, *yeni = self.dil.run(None, dict(inputs_embeds=g, attention_mask=mask, **gec)); l = l[0, -1].astype(np.float64)
            for t in set(cikan): l[t] = l[t] * 1.2 if l[t] < 0 else l[t] / 1.2
            p = l / isi; p = np.exp(p - p.max()); p /= p.sum(); p[p < .05 * p.max()] = 0; p /= p.sum(); t = int(r.choice(len(p), p=p))
            if t == SON: bitti = True; break
            cikan.append(t); g = self.gom.run(None, {'input_ids': np.array([[t]], np.int64), 'position_ids': np.array([[i + 1]], np.int64), 'exaggeration': dy})[0]
            mask = np.concatenate((mask, np.ones((1, 1), np.int64)), 1); gec = {n: y for (n, _, _), y in zip(self.gecmis, yeni)}
        j = np.array([[t for t in cikan if t < BAS]], np.int64)
        return np.squeeze(self.coz.run(None, {'speech_tokens': np.concatenate((istem, j), 1), 'speaker_embeddings': x_vec, 'speaker_features': oz})[0]), bitti

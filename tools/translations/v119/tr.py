# v119 Redo strings, 19 languages. Run: python3 tools/translations/v119/tr.py
import json, os
K = ['Redo', 'Nothing to redo.']
L = {
'es': ['Rehacer', 'Nada que rehacer.'],
'fr': ['Rétablir', 'Rien à rétablir.'],
'de': ['Wiederholen', 'Nichts zu wiederholen.'],
'it': ['Ripeti', 'Niente da ripetere.'],
'pt': ['Refazer', 'Nada para refazer.'],
'nl': ['Opnieuw', 'Niets om opnieuw te doen.'],
'pl': ['Ponów', 'Nie ma czego ponowić.'],
'tr': ['Yinele', 'Yinelenecek bir şey yok.'],
'ru': ['Повторить', 'Нечего повторять.'],
'uk': ['Повторити', 'Нічого повторювати.'],
'ar': ['إعادة', 'لا يوجد ما يمكن إعادته.'],
'hi': ['फिर से करें', 'फिर से करने के लिए कुछ नहीं।'],
'id': ['Ulangi', 'Tidak ada yang bisa diulangi.'],
'tl': ['Ulitin', 'Walang maaaring ulitin.'],
'vi': ['Làm lại', 'Không có gì để làm lại.'],
'ja': ['やり直し', 'やり直す操作はありません。'],
'ko': ['다시 실행', '다시 실행할 작업이 없어요.'],
'zh-Hans': ['重做', '没有可重做的操作。'],
'zh-Hant': ['重做', '沒有可重做的操作。'],
}
p = os.path.normpath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'www', 'i18n.js'))
src = open(p, encoding='utf-8').read(); a = src.index('{'); b = src.rstrip().rstrip(';').rindex('}') + 1
D = json.loads(src[a:b])
for lang in D:
    vals = L[lang]; assert len(vals) == len(K), (lang, len(vals))
    for k, v in zip(K, vals):
        assert ('{0}' in k) == ('{0}' in v), (lang, k, v)
        D[lang][k] = v
open(p, 'w', encoding='utf-8').write(src[:a] + json.dumps(D, ensure_ascii=False, indent=0) + src[b:])
print('merged', len(K), 'strings into', len(D), 'languages')

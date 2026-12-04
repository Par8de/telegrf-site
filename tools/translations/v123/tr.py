# v123 voice call strings, 19 languages. Run: python3 tools/translations/v123/tr.py
import json, os
K = ['Voice call', 'Start voice call', 'You started a voice call.', '{0} started a voice call.', 'Join with video']
L = {
'es': ['Llamada', 'Iniciar llamada de voz', 'Iniciaste una llamada de voz.', '{0} inició una llamada de voz.', 'Unirse con video'],
'fr': ['Appel', 'Lancer un appel vocal', 'Vous avez lancé un appel vocal.', '{0} a lancé un appel vocal.', 'Rejoindre avec la vidéo'],
'de': ['Anruf', 'Sprachanruf starten', 'Du hast einen Sprachanruf gestartet.', '{0} hat einen Sprachanruf gestartet.', 'Mit Video beitreten'],
'it': ['Chiamata', 'Avvia chiamata vocale', 'Hai avviato una chiamata vocale.', '{0} ha avviato una chiamata vocale.', 'Partecipa con video'],
'pt': ['Chamada', 'Iniciar chamada de voz', 'Você iniciou uma chamada de voz.', '{0} iniciou uma chamada de voz.', 'Entrar com vídeo'],
'nl': ['Bellen', 'Spraakoproep starten', 'Je hebt een spraakoproep gestart.', '{0} heeft een spraakoproep gestart.', 'Meedoen met video'],
'pl': ['Rozmowa', 'Rozpocznij rozmowę głosową', 'Rozpocząłeś rozmowę głosową.', '{0} rozpoczyna rozmowę głosową.', 'Dołącz z wideo'],
'tr': ['Sesli arama', 'Sesli arama başlat', 'Sesli arama başlattın.', '{0} sesli arama başlattı.', 'Görüntülü katıl'],
'ru': ['Звонок', 'Начать голосовой звонок', 'Вы начали голосовой звонок.', '{0} начинает голосовой звонок.', 'Присоединиться с видео'],
'uk': ['Дзвінок', 'Почати голосовий дзвінок', 'Ви почали голосовий дзвінок.', '{0} починає голосовий дзвінок.', 'Приєднатися з відео'],
'ar': ['مكالمة', 'بدء مكالمة صوتية', 'بدأت مكالمة صوتية.', 'بدأ {0} مكالمة صوتية.', 'الانضمام بالفيديو'],
'hi': ['वॉइस कॉल', 'वॉइस कॉल शुरू करें', 'आपने वॉइस कॉल शुरू की।', '{0} ने वॉइस कॉल शुरू की।', 'वीडियो के साथ जुड़ें'],
'id': ['Panggilan', 'Mulai panggilan suara', 'Anda memulai panggilan suara.', '{0} memulai panggilan suara.', 'Gabung dengan video'],
'tl': ['Tawag', 'Magsimula ng voice call', 'Nagsimula ka ng voice call.', 'Nagsimula si {0} ng voice call.', 'Sumali nang may video'],
'vi': ['Gọi thoại', 'Bắt đầu cuộc gọi thoại', 'Bạn đã bắt đầu cuộc gọi thoại.', '{0} đã bắt đầu cuộc gọi thoại.', 'Tham gia có video'],
'ja': ['音声通話', '音声通話を開始', '音声通話を開始しました。', '{0}さんが音声通話を開始しました。', 'ビデオで参加'],
'ko': ['음성 통화', '음성 통화 시작', '음성 통화를 시작했어요.', '{0}님이 음성 통화를 시작했어요.', '영상으로 참여'],
'zh-Hans': ['语音通话', '开始语音通话', '你发起了语音通话。', '{0} 发起了语音通话。', '开启视频加入'],
'zh-Hant': ['語音通話', '開始語音通話', '你發起了語音通話。', '{0} 發起了語音通話。', '開啟視訊加入'],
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

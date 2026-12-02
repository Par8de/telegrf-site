# v121 strings (games, calls that ended while asleep), 19 languages. Run: python3 tools/translations/v121/tr.py
import json, os
K = ['Everyone voted. Next question in a moment…', 'The call ended while this device was asleep or away.']
L = {
'es': ['Todos votaron. La siguiente pregunta en un momento…', 'La llamada terminó mientras este dispositivo estaba en reposo o inactivo.'],
'fr': ['Tout le monde a voté. Question suivante dans un instant…', "L'appel s'est terminé pendant que cet appareil était en veille ou inactif."],
'de': ['Alle haben abgestimmt. Gleich kommt die nächste Frage…', 'Der Anruf wurde beendet, während dieses Gerät im Ruhezustand oder abwesend war.'],
'it': ['Hanno votato tutti. Tra poco la prossima domanda…', 'La chiamata è terminata mentre questo dispositivo era in standby o inattivo.'],
'pt': ['Todos votaram. Próxima pergunta em instantes…', 'A chamada terminou enquanto este dispositivo estava em repouso ou ausente.'],
'nl': ['Iedereen heeft gestemd. Zo meteen de volgende vraag…', 'Het gesprek is beëindigd terwijl dit apparaat in slaapstand of afwezig was.'],
'pl': ['Wszyscy zagłosowali. Za chwilę następne pytanie…', 'Połączenie zakończyło się, gdy to urządzenie było uśpione lub nieaktywne.'],
'tr': ['Herkes oy verdi. Sıradaki soru birazdan…', 'Bu cihaz uykudayken veya uzaktayken arama sona erdi.'],
'ru': ['Все проголосовали. Следующий вопрос через мгновение…', 'Звонок завершился, пока это устройство было в спящем режиме или неактивно.'],
'uk': ['Усі проголосували. Наступне питання за мить…', 'Дзвінок завершився, поки цей пристрій був у режимі сну або неактивний.'],
'ar': ['صوّت الجميع. السؤال التالي بعد لحظة…', 'انتهت المكالمة بينما كان هذا الجهاز في وضع السكون أو غير نشط.'],
'hi': ['सबने वोट दे दिया। अगला सवाल बस आने वाला है…', 'यह डिवाइस स्लीप में या दूर था, तभी कॉल खत्म हो गई।'],
'id': ['Semua sudah memilih. Pertanyaan berikutnya sebentar lagi…', 'Panggilan berakhir saat perangkat ini sedang tidur atau tidak aktif.'],
'tl': ['Bumoto na ang lahat. Susunod na tanong sa ilang saglit…', 'Natapos ang tawag habang naka-sleep o wala ang device na ito.'],
'vi': ['Mọi người đã bình chọn. Câu hỏi tiếp theo sắp đến…', 'Cuộc gọi đã kết thúc khi thiết bị này đang ngủ hoặc không hoạt động.'],
'ja': ['全員が投票しました。まもなく次の質問です…', 'このデバイスがスリープ中か離席中に通話が終了しました。'],
'ko': ['모두 투표했어요. 곧 다음 질문이 나와요…', '이 기기가 절전 모드이거나 자리를 비운 사이 통화가 종료되었어요.'],
'zh-Hans': ['大家都投票了。马上进入下一题…', '此设备休眠或离开期间，通话已结束。'],
'zh-Hant': ['大家都投票了。馬上進入下一題…', '此裝置休眠或離開期間，通話已結束。'],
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

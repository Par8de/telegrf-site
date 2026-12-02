# v118 connection-details strings, 19 languages. Run: python3 tools/translations/v118/tr.py
import json, os
K = ['Connection details', 'Video quality', 'No video right now', "held back by this phone's processor", 'held back by the connection',
     'You send', 'You receive', 'From {0}', 'Camera off']
L = {
'es': ['Detalles de la conexión', 'Calidad de video', 'Ahora no hay video', 'limitado por el procesador de este teléfono', 'limitado por la conexión', 'Envías', 'Recibes', 'De {0}', 'Cámara apagada'],
'fr': ['Détails de la connexion', 'Qualité vidéo', 'Pas de vidéo pour le moment', 'limité par le processeur de ce téléphone', 'limité par la connexion', 'Vous envoyez', 'Vous recevez', 'De {0}', 'Caméra coupée'],
'de': ['Verbindungsdetails', 'Videoqualität', 'Gerade kein Video', 'gebremst durch den Prozessor dieses Handys', 'gebremst durch die Verbindung', 'Du sendest', 'Du empfängst', 'Von {0}', 'Kamera aus'],
'it': ['Dettagli connessione', 'Qualità video', 'Nessun video al momento', 'limitato dal processore di questo telefono', 'limitato dalla connessione', 'Invii', 'Ricevi', 'Da {0}', 'Fotocamera spenta'],
'pt': ['Detalhes da conexão', 'Qualidade do vídeo', 'Sem vídeo agora', 'limitado pelo processador deste celular', 'limitado pela conexão', 'Você envia', 'Você recebe', 'De {0}', 'Câmera desligada'],
'nl': ['Verbindingsdetails', 'Videokwaliteit', 'Nu geen video', 'beperkt door de processor van deze telefoon', 'beperkt door de verbinding', 'Je verstuurt', 'Je ontvangt', 'Van {0}', 'Camera uit'],
'pl': ['Szczegóły połączenia', 'Jakość wideo', 'Teraz brak wideo', 'ograniczone przez procesor tego telefonu', 'ograniczone przez połączenie', 'Wysyłasz', 'Odbierasz', 'Od {0}', 'Kamera wyłączona'],
'tr': ['Bağlantı ayrıntıları', 'Video kalitesi', 'Şu an video yok', 'bu telefonun işlemcisi yüzünden düşük', 'bağlantı yüzünden düşük', 'Gönderdiğin', 'Aldığın', '{0} kişisinden', 'Kamera kapalı'],
'ru': ['Сведения о подключении', 'Качество видео', 'Сейчас видео нет', 'ограничено процессором этого телефона', 'ограничено соединением', 'Вы отправляете', 'Вы получаете', 'От {0}', 'Камера выключена'],
'uk': ['Відомості про з’єднання', 'Якість відео', 'Зараз відео немає', 'обмежено процесором цього телефона', 'обмежено з’єднанням', 'Ви надсилаєте', 'Ви отримуєте', 'Від {0}', 'Камеру вимкнено'],
'ar': ['تفاصيل الاتصال', 'جودة الفيديو', 'لا يوجد فيديو الآن', 'محدودة بسبب معالج هذا الهاتف', 'محدودة بسبب الاتصال', 'ترسل', 'تستقبل', 'من {0}', 'الكاميرا مطفأة'],
'hi': ['कनेक्शन की जानकारी', 'वीडियो क्वालिटी', 'अभी कोई वीडियो नहीं', 'इस फ़ोन के प्रोसेसर की वजह से कम', 'कनेक्शन की वजह से कम', 'आप भेज रहे हैं', 'आपको मिल रहा है', '{0} से', 'कैमरा बंद'],
'id': ['Detail koneksi', 'Kualitas video', 'Tidak ada video sekarang', 'dibatasi prosesor ponsel ini', 'dibatasi koneksi', 'Anda kirim', 'Anda terima', 'Dari {0}', 'Kamera mati'],
'tl': ['Detalye ng koneksyon', 'Kalidad ng video', 'Walang video ngayon', 'limitado dahil sa processor ng phone na ito', 'limitado dahil sa koneksyon', 'Ipinapadala mo', 'Natatanggap mo', 'Mula kay {0}', 'Naka-off ang camera'],
'vi': ['Chi tiết kết nối', 'Chất lượng video', 'Hiện không có video', 'bị giới hạn bởi bộ xử lý của điện thoại này', 'bị giới hạn bởi kết nối', 'Bạn gửi', 'Bạn nhận', 'Từ {0}', 'Đã tắt camera'],
'ja': ['接続の詳細', 'ビデオの画質', '今はビデオがありません', 'このスマホの処理能力で制限中', '回線で制限中', '送信', '受信', '{0}から', 'カメラオフ'],
'ko': ['연결 정보', '영상 화질', '지금은 영상이 없어요', '이 휴대폰의 프로세서 때문에 제한됨', '연결 때문에 제한됨', '보내는 영상', '받는 영상', '{0}에게서', '카메라 꺼짐'],
'zh-Hans': ['连接详情', '视频画质', '现在没有视频', '受本机处理器限制', '受网络连接限制', '你发送', '你接收', '来自{0}', '摄像头已关'],
'zh-Hant': ['連線詳情', '影片畫質', '現在沒有影片', '受本機處理器限制', '受網路連線限制', '你傳送', '你接收', '來自{0}', '相機已關'],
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

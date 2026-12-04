// The Telegrf guide: one source for the in-app guide (Settings → Help and support) and the PDF (tools/make-guide-pdf.mjs).
// Sections marked owner: true are only in the owner's PDF. Keep it in plain words; update it when a feature changes.
window.TELEGRF_GUIDE = {
  version: 124,
  updated: 'November 2026',
  sections: [
    {
      id: 'start', title: 'Getting started',
      intro: 'Telegrf is for calls, video, messages and files that go straight from one device to another. There are no accounts and no passwords, and nothing you send is kept on a server.',
      items: [
        { h: 'The first three steps', p: 'The start screen shows a short Getting started list until you\'ve done each step: 1. Add your name and photo at the top, so people know who\'s calling. 2. Connect: send someone your code, or type theirs under Join someone. 3. When the call ends, tap Save at the top of the screen, check their name (type one if they didn\'t add theirs) and save. Next time, call them from Contacts with no code. Tap Hide to put the list away.' },
        { h: 'Where it works', p: 'Open telegrf.com in a browser on a phone, tablet or computer, or install the Android app. On an iPhone, open telegrf.com in Safari, tap Share, then "Add to Home Screen" so it works like an app and can ring you.' },
        { h: 'Who can use it', p: 'Telegrf is for adults. The first time you open it, it asks for your date of birth, and people under 18 can\'t continue.' },
        { h: 'Your name and photo', p: 'At the top of the start screen, tap the circle to add a photo and type your name. If you connect without a name, Telegrf asks for one, so the other person can save you to their contacts. They stay on your device and are shown to the people you connect with only while you\'re connected. Photos are redrawn before sending, which removes hidden details like where the picture was taken.' },
        { h: 'Your code', p: 'Your 6-digit code is on the start screen with a QR square. Share it, or let someone scan it, to connect right now. A new code appears each time, so an old code can\'t be used to reach you later.' },
        { h: 'Your number', p: 'Every device also gets a permanent 8-digit number that never changes. People can save it and call you any time, like a phone number. Tap Manage next to it to protect it, back it up or move it to a new phone.' },
        { h: 'Your language', p: 'Pick Your language on the start screen or in Settings. Every button and notice switches to that language, and everyone\'s messages are translated into it on your device. Telegrf speaks 19 languages plus English.' }
      ]
    },
    {
      id: 'connect', title: 'Connecting with people',
      items: [
        { h: 'Join someone', p: 'Type their 6-digit code in Join someone, open their invite link, or scan their QR square with your camera.' },
        { h: 'Call a number', p: 'Type an 8-digit number in Join someone (the button changes to Call), or tap the green button next to a contact. If Telegrf is open on their device it rings right away; if it\'s closed and they turned on ringing, their phone rings with a notification.' },
        { h: 'Accept or decline', p: 'When someone asks to connect you see their name and photo with Accept, Decline, or Decline and block this device. Nobody joins until you accept.' },
        { h: 'Contacts', p: 'After a call, a Save offer appears at the top of the start screen. Tap Save to check their name and photo (type a name if they didn\'t add one) and save. You can also save someone during a call from their card, or add a contact by number. Contacts live only on your device. Tap a contact to rename it, change its photo or remove it.' },
        { h: 'Ringing when Telegrf is closed', p: 'In Settings, turn on Ring me when Telegrf is closed, and choose who can ring you: anyone with your number, or only your contacts. On iPhone this works when Telegrf was added to the Home Screen.' },
        { h: 'Group calls', p: 'Up to 6 people can be in one call (10 in class mode). In a call, tap Add people to show your code, QR square and invite link. Everyone connects straight to everyone else.' },
        { h: 'Rooms', p: 'A room is a standing hangout for a group, with a name and a secret link. Share the link once; anyone who has it can drop in whenever someone is there. Up to 6 people. Nothing about a room is stored on a server.' },
        { h: 'If the connection drops', p: 'Telegrf reconnects by itself. If your phone restarts the page, Telegrf rejoins the same call within a few minutes without anyone having to accept again. Leaving with the red button, closing the app, or closing the tab or window on a computer ends it for good, and the other side hangs up within seconds: the other phone never rejoins on its own, even if it didn\'t hear you hang up.' }
      ]
    },
    {
      id: 'talk', title: 'Talking and video',
      items: [
        { h: 'Hold to talk', p: 'Press and hold the round talk button to speak, like a walkie-talkie. Let go to listen.' },
        { h: 'Beep', p: 'Beep plays an alert on the other devices and makes your picture pulse there. Handy when someone isn\'t looking at their phone.' },
        { h: 'Voice calls', p: 'Tap Voice call to talk with just your voices, like a phone call. The others are asked to Join (voice only) or Join with video. Anyone can turn their camera on partway through without the call starting over, and turn it off again.' },
        { h: 'Video calls', p: 'Tap Video. Your camera turns on, and the others are asked whether to turn on theirs, join with just audio, or decline. Nobody\'s camera ever turns on by itself. Video works with up to 4 people (10 in class mode). The buttons are microphone, camera, effects, switch camera, full screen, point on video, show a document and leave video.' },
        { h: 'The buttons in a call', p: 'Each round button has its name under it: Add, Video, Beep, Walkie, More and Leave. More is grouped into Share, Work and class, and Fun. On a phone the video bar keeps the microphone, camera, effects, switch camera and end buttons; full screen, documents and pointing are in More. The first time you are in a call, three quick tips show where things are.' },
        { h: 'Camera effects', p: 'Tap Effects during video for blurred or replaced backgrounds (or your own photo), face effects like dog, cat, avatar, hair and eye color, and color looks like Warm, Vintage and Noir. Effects run on your device.' },
        { h: 'Voice changer', p: 'More → Voice changes how you sound: Normal, Chipmunk, Deep, Robot, Alien or Echo. It works in calls and video.' },
        { h: 'Live captions', p: 'More → Captions shows what people say as text on the call screen, translated into your language when needed. It runs on your device.' },
        { h: 'Talk to type', p: 'In the paperclip menu, Talk to type turns what you say into a written message you can check before sending.' },
        { h: 'Voice notes', p: 'Tap the microphone next to the message box to record a voice note, then send it. It comes with a written transcript, translated if needed.' }
      ]
    },
    {
      id: 'chat', title: 'Messages, photos and files',
      items: [
        { h: 'Messages', p: 'Type in the message box. Messages float over the call screen and go to everyone in the call. Nothing is kept: the chat is gone when the call ends.' },
        { h: 'Automatic translation', p: 'Messages in another language are translated into yours on your device. Press and hold a translated message and tap Show original to see the exact words. Turn translation off in Settings to see everything as written.' },
        { h: 'Reactions and replies', p: 'Press and hold a message to react, reply, copy, edit or delete it (edit and delete work on your own messages). Double-tap for a quick heart.' },
        { h: 'Live reactions', p: 'Send certain emoji on their own, like 🔥, 🎆, 🎉, 🌧️ or 🚀, and the whole call screen plays an animation with sound for everyone. Or tap the sparkle in the message box to pick one. On a laptop, click a group name above the box (Hype, Party, Nature...) to jump to it, or use the arrow keys.' },
        { h: 'Photos and videos', p: 'Use the paperclip to send photos, or the camera button to take a photo (or hold it to record a video). Tap a photo to see it full screen, then Save or Share.' },
        { h: 'View-once photos', p: 'Paperclip → View-once photo. The other person can open it one time, then it\'s gone.' },
        { h: 'Files', p: 'Send any kind of file at full quality. In a group you choose who gets it. Received files are listed under Files, where you can save them.' },
        { h: 'Music and video player', p: 'Music and video files get a Play button under Files. The player plays from your own device, so nothing is uploaded. Tap the waveform to jump around, change the speed, and use Set A and Set B to loop one part. Compare with switches between two versions (like Mix 1 and Mix 2) at the same moment. Type a note to send something like "vocals too loud" pinned to that time: tapping it opens the file right there on their phone. All the music and videos from the call are listed in the player, and it can play them in order. If a file won\'t play on your device, Save it and open it in another app.' },
        { h: 'Polls and games', p: 'Paperclip → Poll to ask a question with choices. Paperclip → Game to play quick games in the chat: Tic-tac-toe, Four in a Row, Would You Rather, Truth or Dare or Trivia.' },
        { h: 'Minimize or close', p: 'Game mode, documents and the chalkboard all have the same two buttons at the top. Minimize puts it away so you can see the call, and a bar with its name stays on screen: tap the name to go back, or the × on the bar to close it. Close ends it. If you are the one showing a document or hosting a game, Close ends it for everyone (Telegrf asks first, and offers to save a chalkboard with work on it); if someone else is, Close just takes it off your screen, and in a game you leave and they see that you left. End class mode also closes the chalkboard.' },
        { h: 'Game mode', p: 'More → Game mode (or Paperclip → Game → Game mode) opens a big board beside the call: Checkers, Chess, Four in a Row, Word Tiles, Tic-tac-toe, Trivia, Would You Rather and Truth or Dare. Everyone in the call sees the same game; two-player games let you pick who plays and the others watch. In Checkers, jumping is your choice; either player can turn on Must jump before the first move, and after a jump you can keep jumping or tap End turn. Word Tiles is for 2 to 4 players and uses no dictionary, so the family keeps it honest. The person who starts a game hosts it: New game and Pick another game are on their screen. Opening Game mode again always shows the list of games, so you can switch straight to another one; once a game is over, or after you leave it, anyone can pick the next game. The down arrow goes back to the call and the Game button brings it back. Someone who joins the call partway through sees the game right away. In Trivia and Would You Rather, once everyone has answered the next question comes up by itself after a few seconds, and anyone can press Next question to go sooner.' },
        { h: 'Money requests', p: 'Paperclip → Request money sends a card with Pay buttons for Cash App, Venmo or PayPal. Add your payment names in Settings under Get paid. Telegrf never handles the money.' },
        { h: 'Disappearing messages', p: 'More → Disappearing makes new messages vanish from every screen after 30 seconds, 5 minutes or 1 hour.' }
      ]
    },
    {
      id: 'translate', title: 'Translation',
      items: [
        { h: 'Languages', p: 'English, Spanish, French, Chinese (Simplified and Traditional), Portuguese, Dutch, Russian, Japanese, German, Italian, Arabic, Hindi, Korean, Vietnamese, Ukrainian, Polish, Turkish, Indonesian and Tagalog. Jamaican Patwa readers get English.' },
        { h: 'Private by design', p: 'Translation runs on your device. The first time, it downloads a language pack (about 12 to 33 MB) and keeps it for next time. Your messages are never sent to a translation service.' },
        { h: 'Face-to-face translator', p: 'More → Translator splits the screen for two people talking in person in different languages. Each side speaks, and the other side sees the translation, with an option to read it out loud. Available on Android and computers.' }
      ]
    },
    {
      id: 'docs', title: 'Documents during calls',
      intro: 'Show a PDF or pictures beside the call, fill in forms, sign and save. Great for doctors, tax preparers, tutors and families.',
      items: [
        { h: 'Show a document', p: 'More → Show a document (on a computer, also the document button on the video bar). Choose Open a file, Scan with a phone, or Blank page. Everyone sees the same page beside the call.' },
        { h: 'Tools', p: 'Point, highlight, draw, type text, move typed text, erase, undo and clear. When you pick Draw, Highlight or Type, a row appears under the tools to choose the color and the size (thin, medium or thick). Marks show up on everyone\'s screen. Open several documents at once and switch between them with the tabs.' },
        { h: 'Chalkboard', p: 'For teaching, especially from a computer. Open it from Show a document, or press Chalkboard on the class mode bar. A wide green board fills the screen and everything on it is big enough for a class to read without zooming. On a computer you can type right away: Enter goes to the next line, like working a problem down the board. Typing * makes ×, ^2 makes ², <= makes ≤, and the symbol buttons add ÷ √ π ½ and more. Chalk comes in six colors and three sizes, and you can also draw with the mouse, a pen tablet or a finger. On a phone it opens with the pen, for writing with a finger; to type, tap T and then the board, and only the board, the math keys and Done stay on screen above the keyboard. Everyone sees the words as they are typed, so you can type 10 + 10 = and a student can tap T, then the board just after it, and finish the problem while you watch. To change a line already on the board, pick T and click the line (or double-click it with the pointer); fix it and press Enter or Esc. Two or more people can type in the same line at the same time, like a shared document, and everyone sees one line. Undo takes back your last step and Redo puts it back (Ctrl+Z and Ctrl+Y on a computer). Students can press Full screen to see only the board, and the + button adds another board.' },
        { h: 'Blank page', p: 'A clean page to write and draw on together, like a whiteboard. Useful for tutoring.' },
        { h: 'Fill in forms', p: 'Fillable PDFs (like tax forms) show their boxes. Type in them and everyone sees the answers.' },
        { h: 'Sign', p: 'Tap Sign, draw your signature, then tap where it goes on the page.' },
        { h: 'Save as PDF', p: 'Save makes a PDF with all the answers, marks and signatures. You can add an activity record page that lists who did what and when, with a fingerprint that shows if the file was changed later.' },
        { h: 'Who can save', p: 'The person who opened the document decides: Only you can save, or Others can save. Others can tap Ask to save.' },
        { h: 'Scan with a phone', p: 'On a computer, choose Scan with a phone and scan the QR code with a phone. Take pictures of pages or an ID card; Telegrf straightens them and sends them to the computer.' }
      ]
    },
    {
      id: 'work', title: 'Tools for work and teaching',
      items: [
        { h: 'Point on video', p: 'More → Point on video (on a computer, also the crosshair button on the video bar). One person\'s camera is shown big on both screens. Tap to point, draw, add arrows and labels, or Freeze so both screens hold the same still picture. Save keeps the marked picture. Made for repair techs, IT help and anyone guiding someone far away.' },
        { h: 'Help me mode', p: 'More → Help. Someone who can\'t find a button asks for help; the helper picks what they need and the right button glows on their screen. If allowed, the helper can press some buttons for them. They can never sign, save, send files or see anything outside Telegrf.' },
        { h: 'Class mode', p: 'More → Class mode, for a small class of up to 10. The teacher needs a computer, or a tablet held sideways, so the chalkboard and the class both fit; students can join from any phone. The teacher\'s video gets the best quality, students send lighter video, and the teacher can show one student big, mute everyone and see raised hands. The class bar tucks into a small cap button at the bottom-left after a few seconds so it never covers anyone\'s face: tap the cap to bring it back. The teacher\'s cap shows how many hands are up.' },
        { h: 'Record the call', p: 'More → Record, on computers. Everyone in the call is asked first, and recording starts only if everyone agrees. It stops if someone new joins. The file is saved on the recording computer only.' },
        { h: 'Share your screen', p: 'More → Share screen, on computers. Everyone sees your screen in place of your camera.' },
        { h: 'Draw on screen', p: 'More → Draw lets everyone doodle on the call screen. Doodles fade after a few seconds.' },
        { h: 'Watch together', p: 'More → Watch together plays a video or song from your device, streamed live to everyone in the call.' }
      ]
    },
    {
      id: 'biz', title: 'Business features',
      items: [
        { h: 'Business account', p: 'Settings → Account type → Business. Add your business name, what you do, hours and website. Customers see this when they connect, and your photo becomes your logo.' },
        { h: 'QR poster', p: 'Settings → Business profile → Make my QR poster. Print it or post it; customers scan it to call you.' },
        { h: 'Waiting room', p: 'While you\'re with one customer, new callers wait in line instead of being turned away. Turn it on in Settings.' },
        { h: 'Services and prices', p: 'Settings → Business profile → Services and prices. Type one per line, like "Haircut – $25", up to 12. Customers see the list in the chat when they connect.' },
        { h: 'Greeting message', p: 'Settings → Business profile → Greeting message. It\'s sent automatically in the chat when a customer connects to you, for example "Thanks for calling! How can we help?". It isn\'t sent when you call someone.' },
        { h: 'Quick replies', p: 'Save answers you type often under Settings → Business profile → Quick replies, one per line. In a chat, tap the paperclip, then Quick replies, and tap one. It goes into the message box so you can change it before sending.' },
        { h: 'Labels and notes on contacts', p: 'Open a contact to give it a label (New customer, Regular, VIP, Paid, Owes money, Follow up and more) and a private note. Only you see them. The address book can show just one label, and when that person calls, their label and note appear at the top of the chat.' },
        { h: 'Schedule a call', p: 'Open a contact and tap Schedule a call (or use Settings → Business profile). Pick the day, time and length, then Send invite. They get a calendar invite with your link; at that time they tap it to call you. Add to my calendar puts the same appointment in yours.' },
        { h: 'Save a transcript', p: 'Turn on captions (More → Captions), then tap Save transcript above the captions, or say yes when you turn captions off. It saves a text file of what the others said, with names and times, on this device. The others are told you saved it. Your own words aren\'t included, because captions only show what others say.' },
        { h: 'Get paid', p: 'Add Cash App, Venmo or PayPal names in Settings to send money requests in chats.' }
      ]
    },
    {
      id: 'live', title: 'Going live (Showtime)',
      items: [
        { h: 'Showtime', p: 'On the start screen, Showtime turns on your camera and goes live. People with your code or link can watch, comment and send hearts.' },
        { h: 'Who can watch', p: 'You\'re asked before each person starts watching, unless you untick Ask me before people watch under the Code button. A small number of people can watch at once (5 by default).' }
      ]
    },
    {
      id: 'broadcast', title: 'Broadcast mode (look like a TV news show)',
      intro: 'Turn your phone or computer into a small TV studio: name bars, Breaking News banners, a news ticker, captions, a teleprompter and recording, with no extra equipment.',
      items: [
        { h: 'Start a broadcast', p: 'On the start screen, tap Broadcast (next to Showtime). Your camera turns on and the show graphics appear. People join with your code or link, just like Showtime, and see everything you see except the teleprompter.' },
        { h: 'Interviews in a call', p: 'During a video call, tap More → Broadcast. Everyone in the call appears side by side (or one person as a guest in a box), each with their own name bar. Only you see the studio view; it is for recording and posting the interview.' },
        { h: 'Broadcast controls', p: 'Tap Broadcast controls to change the show. Graphics: put up a banner (Breaking News, Special Report, Live, Developing Story, Update, Weather Alert or your own words) with a headline under it, and Take banner off when done. Names: add a title under each person\'s name, like Reporter or Guest. Ticker: type headlines, one per line, to scroll across the bottom. Look: your show name and logo, colors, layout and shape.' },
        { h: 'Teleprompter', p: 'Paste your script under Broadcast controls → Prompter, then tap Teleprompter. The words scroll over your screen while you read, with Pause, faster/slower and Back to top. Only you see it; viewers and the recording never show it.' },
        { h: 'Closed captions', p: 'Turn on Closed captions under Graphics to show what is being said as words on screen. The first time, the phone downloads a speech model (about 75 MB), so use Wi-Fi.' },
        { h: 'Record and post', p: 'Tap Record in Broadcast controls. The video is saved on your device with all the graphics, named after your show, ready to post to the apps you use. Choose Tall for phone-style video apps or Wide for computers and TV. In a call, everyone is asked first and recording starts only when they all agree.' },
        { h: 'The Telegrf mark', p: 'A small Made with Telegrf mark sits in the corner of broadcasts. Business accounts can turn it off under Graphics.' },
        { h: 'Close or minimize', p: 'In a call, Minimize keeps the broadcast running and shows a bar; tap it to come back. Close stops the broadcast (and saves the recording if one is running). For a broadcast from the start screen, the × ends it for everyone watching.' },
        { h: 'Good to know', p: 'Broadcasts go phone to phone, so only a small number of people can watch live at once. For a big audience, record the show and post it.' }
      ]
    },
    {
      id: 'offline', title: 'Offline walkie-talkie (no signal needed)',
      intro: 'Talk to Telegrf phones near you when there is no internet, Wi-Fi or cell signal: job sites, basements, events, campsites and power outages.',
      items: [
        { h: 'What it is', p: 'A push-to-talk radio built into the Telegrf Android app. Phones find each other over Bluetooth and Wi-Fi directly, phone to phone, so nothing goes through the internet or a cell tower. Everyone on the same channel hears each other.' },
        { h: 'Start talking', p: '1. On the start screen, tap Open walkie-talkie. 2. Check your name and type a channel name your crew agrees on, like Crew 7. 3. Tap Join channel and allow Nearby devices (and the microphone the first time). 4. When the people around you join the same channel, their names appear at the top.' },
        { h: 'Talk and listen', p: 'Hold the big orange button, talk, and let go to send. With gloves on, tap once to start and tap again to send. Messages up to a minute long play out loud on everyone\'s phone as they arrive; tap ▶ to hear one again. Your phone buzzes when a message comes in.' },
        { h: 'How far it reaches', p: 'About 15 to 30 m (50 to 100 ft) from one phone to the next, a bit more outdoors with a clear line of sight, and less through walls, floors, metal and bodies. Hold the phone out rather than in a pocket. Every phone on the channel also passes messages along to the phones it can reach (up to four hops), so a crew spread out in a line can reach further than one phone to another. For miles of distance, like an office talking to people in the field, you need satellite messaging or two-way radios instead.' },
        { h: 'Bluetooth or Wi-Fi (test)', p: 'Before joining, pick a connection. Bluetooth works on every Android phone. Wi-Fi (test) uses Wi-Fi Aware, phone-to-phone Wi-Fi with no router, and can reach further on phones that support it; Wi-Fi must be on but not connected to anything. Everyone on the channel has to pick the same one. If a phone doesn\'t support Wi-Fi mode, Telegrf says so and uses Bluetooth.' },
        { h: 'Who can hear it', p: 'Only phones using the same channel name connect, and every message is encrypted with the channel name, so phones that pass a message along can play it only if they are on the channel too. Use a channel name that is hard to guess if the talk is private. Messages aren\'t saved anywhere; they are gone when you leave the channel.' },
        { h: 'What it needs', p: 'The Telegrf app on Android, with Bluetooth, Wi-Fi and Location switched on (Wi-Fi doesn\'t need to be connected to anything) and Google Play services (most Android phones have them). In airplane mode, turn Bluetooth and Wi-Fi back on. Keep Telegrf open on the walkie-talkie screen, or minimize it and stay in the app; locking the phone or switching apps stops it. It isn\'t available on iPhone or in a web browser yet.' },
        { h: 'Close or minimize', p: 'Minimize keeps the channel on and shows a bar with the channel name; tap it to come back. Close, Leave channel or the × on the bar turns the walkie-talkie off.' }
      ]
    },
    {
      id: 'safety', title: 'Privacy and safety',
      items: [
        { h: 'Straight between devices', p: 'Calls, messages and files go directly between devices, encrypted. When networks block that, they pass through Telegrf\'s relay, still encrypted. No messages, photos or files are stored on any server.' },
        { h: 'Safety code', p: 'Tap someone\'s name or picture to see a 12-digit safety code. If both screens show the same digits, nobody is secretly in the middle.' },
        { h: 'Block and report', p: 'Tap a name or picture to Block (they can never connect or ring you again) or Report (sends the reason and, only if you tick the box, their last messages).' },
        { h: 'App lock', p: 'Settings → App lock keeps your contacts and number behind a code, with Face ID or fingerprint where available.' },
        { h: 'Keep your number safe', p: 'Tap Manage next to your number to protect it with Face ID or fingerprint, write down a backup code, move it to a new phone with a QR code, restore it, or get a new number.' }
      ]
    },
    {
      id: 'settings', title: 'Settings',
      items: [
        { h: 'What\'s in Settings', p: 'Your language, account type, translate messages, beep and message sounds, join and leave sounds, vibrate, business profile, get paid, app lock, light or dark look, volume for each kind of sound, your number, ringing, Help and support, and the Terms and Privacy Policy.' }
      ]
    },
    {
      id: 'support', title: 'Help and support',
      items: [
        { h: 'User guide', p: 'Settings → Help and support → User guide shows this guide. Search it, translate it on your device, or download it as a PDF.' },
        { h: 'Fix a problem', p: 'Runs a quick check of your internet, the Telegrf service, camera, microphone, notifications and storage, and tells you what to do about anything that isn\'t working.' },
        { h: 'Report a problem or idea', p: 'Describe what happened, attach a screenshot if you like, and choose whether to include device details (never your messages). You get a request number.' },
        { h: 'My requests', p: 'See the replies from Telegrf support and answer them. A dot appears when there\'s a new reply.' }
      ]
    },
    {
      id: 'trouble', title: 'Fixing common problems',
      items: [
        { h: 'Can\'t connect to someone', p: 'Check that both devices are online and the code hasn\'t changed (codes change each time Telegrf opens). Try their 8-digit number instead. On work or school Wi-Fi, try mobile data. Run Fix a problem to check the Telegrf service.' },
        { h: 'They can\'t hear me, or I can\'t hear them', p: 'Check the microphone button isn\'t muted and the phone isn\'t on silent. Make sure Telegrf is allowed to use the microphone in your phone or browser settings. Check Settings → Volume. If a Bluetooth headset is connected, the sound may be going there.' },
        { h: 'Camera doesn\'t work', p: 'Allow camera access in your phone or browser settings, then try again. Close other apps that might be using the camera. On a computer, check that the right camera is chosen in the browser.' },
        { h: 'My phone doesn\'t ring', p: 'Turn on Settings → Ring me when Telegrf is closed and allow notifications. On iPhone, Telegrf must be added to the Home Screen and opened from there. Check Who can ring you, and that the caller isn\'t blocked.' },
        { h: 'Messages aren\'t translated', p: 'Check Settings → Translate messages is on and Your language is right. The first translation downloads a language pack, which needs an internet connection and some free space.' },
        { h: 'A file or PDF won\'t save', p: 'Check the device has free space. For shared documents, the person who opened it may have set Only you can save; tap Ask to save.' },
        { h: 'I lost my number or contacts', p: 'Open Your number → Restore a saved number and use your Face ID / fingerprint passkey or your backup code. Without either, the old number can\'t be recovered; tap Get a new number.' },
        { h: 'Calls won\'t connect in another country', p: 'Calls go over the internet. On most Wi-Fi they connect straight to the other person, and on hotel, office, school or airport Wi-Fi Telegrf sends them through its relay automatically. Some countries and internet providers block internet calling on purpose; there calls may not connect, may drop, or the app may not open at all, and the relay can\'t get around that. Follow the local rules where you are.' },
        { h: 'Video is frozen or blurry', p: 'Video adapts to the connection. Tap the green status at the top of the call to see Connection details: the size and speed of the video you send and receive, and whether it is being held back by the connection or by the phone. If it says the phone\'s processor, turn off face effects and backgrounds, close other apps and let the phone cool down. If it says the connection, move closer to the Wi-Fi router or switch to mobile data.' },
        { h: 'The offline walkie-talkie finds nobody', p: 'Everyone must use exactly the same channel name (capital letters don\'t matter) and keep Telegrf open on the walkie-talkie screen. Turn Bluetooth, Wi-Fi and Location on, allow Nearby devices for Telegrf in the phone\'s settings, and move within about 15 m (50 ft) of each other to start, ideally with a clear line between you. Battery saver can stop it; turn it off while using the walkie-talkie.' },
        { h: 'Broadcast graphics or captions don\'t show', p: 'Check the item is ticked in Broadcast controls (Name bars, LIVE badge, Clock, Closed captions; the ticker needs Show the ticker and at least one headline). Captions need a one-time download of about 75 MB and work best in a quiet room. If the recording won\'t save, check the device has free space.' },
        { h: 'Something else', p: 'Settings → Help and support → Report a problem. Include what you were doing and what you expected to happen.' }
      ]
    },
    {
      id: 'who', title: 'Who Telegrf is for', owner: true,
      intro: 'Ways to describe Telegrf to different kinds of customers.',
      items: [
        { h: 'Doctors and clinics', p: 'Video visits with lab results shown beside the call, pointing and highlighting, forms filled in together, signatures, and a PDF with an activity record. Nothing stored on a server.' },
        { h: 'Tax preparers and accountants', p: 'Collect check stubs and ID scans from a client\'s phone, fill tax forms together, sign and save, all in one call.' },
        { h: 'Tutors and teachers', p: 'Blank pages to write and draw on, several documents at once, class mode for up to 10, and recording with everyone\'s consent.' },
        { h: 'Construction and field crews', p: 'The offline walkie-talkie: push-to-talk on the Android phones crews already carry, with no signal needed on a job site, in a basement or during an outage. Phones pass messages along, so a spread-out crew reaches further. No radios to buy or charge.' },
        { h: 'News bloggers and creators', p: 'Broadcast mode: name bars, Breaking News banners, a ticker, captions and a teleprompter on the phone they already have, recorded with the graphics and ready to post. No switcher, prompter or studio to buy. Interviews work in a regular video call.' },
        { h: 'IT, repair and field service', p: 'Point on video: the client shows the problem with their phone camera and the tech points, draws and labels on a frozen picture.' },
        { h: 'Families', p: 'Help me mode for parents who can\'t find a button, document signing for paperwork, and translation for relatives who speak another language.' },
        { h: 'Small businesses', p: 'Business profile with services and prices, a greeting message, quick replies, contact labels and notes, scheduled calls with calendar invites, call transcripts, QR poster, waiting room and money requests.' },
        { h: 'Friends', p: 'Rooms, games, polls, live reactions, camera effects, voice changer and watch together.' }
      ]
    },
    {
      id: 'owner', title: 'For the owner', owner: true,
      items: [
        { h: 'Admin page', p: 'telegrf.com/admin, signed in with the ADMIN_PASSWORD secret. Switch features on and off for everyone without an update, set a maintenance message, choose how VPN connections are treated, read reports, ban devices or networks, and answer support requests.' },
        { h: 'Support requests', p: 'New requests appear in the admin page under Support requests with the person\'s description, optional email, device details and screenshot. Your reply shows up in their app under My requests. Requests are deleted after 180 days.' },
        { h: 'What\'s stored', p: 'The website keeps switches, bans, reports, support requests, the pass-signing key, and for each number its public key, ring settings and blocked fingerprints. Never messages, photos, files, names or contact lists.' },
        { h: 'Versions', p: 'Website and apps: Version 124 (Android 11.7). Everyone needs a recent version for the newest features; older versions keep working with the features they have.' },
        { h: 'Later ideas (need a server)', p: 'Premium video relay for big groups, fax sending, DocuSign signatures, and dispatch.' }
      ]
    }
  ]
};

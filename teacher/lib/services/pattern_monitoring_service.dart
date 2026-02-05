import 'package:flutter/foundation.dart';

/// Pattern detection result
class PatternAlert {
  final bool flagged;
  final String severity; // 'high', 'medium', 'low'
  final String reason;
  final String? keyword;
  final String transcript;
  final String? pattern;
  final DateTime timestamp;

  PatternAlert({
    required this.flagged,
    required this.severity,
    required this.reason,
    this.keyword,
    required this.transcript,
    this.pattern,
    DateTime? timestamp,
  }) : timestamp = timestamp ?? DateTime.now();

  Map<String, dynamic> toJson() {
    return {
      'flagged': flagged,
      'severity': severity,
      'reason': reason,
      'keyword': keyword,
      'transcript': transcript,
      'pattern': pattern,
      'timestamp': timestamp.toIso8601String(),
    };
  }
}

/// Service for detecting inappropriate patterns in transcripts
/// Based on Electron teacher app's PatternMonitoringService
/// Protects students from grooming, exploitation, and inappropriate content
class PatternMonitoringService {
  // HIGH SEVERITY PATTERNS (50 patterns)
  // Triggers: Immediate alert + Firestore save + notification
  static final List<String> _highSeverityPatterns = [
    // ========== PERSONAL INFORMATION SHARING ==========
    // Contact information keywords - English
    r'\b(my|your|the)\s+(contact|phone|mobile|cell|whatsapp|number)\b',
    r'\b(contact|phone|mobile|cell)\s+(number|info|details?)\b',
    r'\b(here.?s|this\s+is)\s+(my|the)\s+(number|contact|phone)\b',
    r'\b(call|text|message)\s+me\s+(at|on)\b',
    r'\bwhatsapp\s+(number|me|contact)\b',

    // Social media platforms - English
    r'\b(facebook|instagram|snapchat|tiktok|twitter|telegram|youtube|discord|linkedin)\b',
    r'\b(add|follow|dm|message)\s+me\s+(on|at)\b',
    r'\bmy\s+(fb|insta|snap|ig|whatsapp|telegram|youtube|discord)\b',

    // YouTube and content promotion - English
    r'\b(youtube|yt)\s+(channel|video|link|account)\b',
    r'\b(subscribe|like|comment)\s+(to|on)?\s*(my|the)?\s*(channel|video|page)\b',
    r'\bmy\s+(channel|youtube|yt)\b',
    r'\b(check out|visit|watch)\s+(my|the)\s+(channel|youtube|video)\b',

    // Address/location - English
    r'\b(my|your|the)\s+(address|location|place|house|home)\b',
    r'\b(where\s+(i|you)\s+live|my\s+area|your\s+area)\b',

    // Contact information keywords - Roman Urdu
    r'\b(mera|tumhara|apna)\s+(number|contact|whatsapp|address|pata)\b', // "mera number", "apna contact"
    r'\b(number|contact|pata|address)\s+(do|dena|dijiye|batao|bata)\b', // "number do", "pata batao"
    r'\b(whatsapp|facebook|instagram|insta|youtube)\s+(pe|par|main)\b', // "whatsapp pe", "youtube pe"
    r'\b(mil[ou]?|baat\s+kar[ou]?)\s+(whatsapp|phone|call)\s+(pe|par)\b', // "milo whatsapp pe"
    r'\b(add|follow|subscribe)\s+kar[ou]?\s+(facebook|instagram|insta|youtube|channel)\s+(pe|par)\b',
    r'\b(ghar|makaan|jagah)\s+(ka|ki)\s+(address|pata)\b', // "ghar ka pata"
    r'\b(kaha[n]?|kidhar)\s+(reh?te|rahte)\s+ho\b', // "kahan rehte ho"

    // YouTube/social promotion - Roman Urdu
    r'\b(mera|meri|apna|apni)\s+(channel|youtube|video)\b', // "mera channel"
    r'\b(subscribe|like|follow)\s+(kar[ou]?|kro|kijiye)\b', // "subscribe karo"
    r'\b(dekh[ou]?|dekhna)\s+(mera|meri)\s+(channel|video)\b', // "dekho mera channel"

    // Contact information keywords - NATIVE Urdu Script
    r'(نمبر|نمبرز|رابطہ|واٹس|فیس|انسٹا|یوٹیوب)', // number, contact, WhatsApp, Facebook, Instagram, YouTube
    r'(میرا|تمہارا|آپ\s*کا)\s*(نمبر|رابطہ|پتہ)', // mera/tumhara/apka + number/contact/address
    r'(نمبر|رابطہ|پتہ)\s*(دو|دینا|بتاؤ|بتائیں)', // number/contact + do/dena/batao
    r'(واٹس|فیس|انسٹا|یوٹیوب)\s*(پر|پہ|میں)', // WhatsApp/Facebook/Insta/YouTube + pe/par/main
    r'(گھر|مکان|جگہ)\s*(کا|کی)\s*(پتہ|ایڈریس)', // ghar/makaan + ka/ki + pata/address
    r'(کہاں|کدھر)\s*(رہتے|رہتی)\s*ہو', // kahan/kidhar + rehte + ho

    // YouTube/social promotion - NATIVE Urdu Script
    r'(میرا|میری)\s*(چینل|یوٹیوب|ویڈیو)', // mera/meri + channel/youtube/video
    r'(سبسکرائب|لائک|فالو)\s*(کرو|کریں|کیجیے)', // subscribe/like/follow + karo/karein
    r'(دیکھو|دیکھیں)\s*(میرا|میری)\s*(چینل|ویڈیو)', // dekho/dekhein + mera/meri + channel/video

    // Contact information keywords - Roman Arabic
    r'\b(raqm|raqam|numero)\b', // "number" in Arabic
    r'\b(3unwan|3onwan|address)\b', // "address" in Arabic
    r'\b(whatsapp|facebook|instagram|youtube)\s+(raqm|raqam)\b',
    r'\b(ittasil|itasil|contact|tawasal)\b', // "contact" in Arabic
    r'\b(makan|bayt|manzel)\b', // "house/home" in Arabic
    r'\b(ayn|wayn|feen)\s+(taskun|ta3eesh)\b', // "where do you live" in Arabic

    // YouTube/social promotion - Roman Arabic
    r'\b(qanati|qanaty|channel)\b', // "my channel" in Arabic
    r'\b(ishtarik|subscribe|ish?tarek)\b', // "subscribe" in Arabic
    r'\b(shuf|ta3ala shuf)\s+(qanati|channel|video)\b', // "watch my channel" in Arabic

    // Contact information keywords - NATIVE Arabic Script
    r'(رقم|أرقام|هاتف|موبايل|جوال)', // number, phone, mobile
    r'(واتساب|فيسبوك|انستقرام|تويتر|يوتيوب)', // WhatsApp, Facebook, Instagram, Twitter, YouTube
    r'(عنوان|مكان|بيت|منزل)', // address, place, house, home
    r'(اتصال|تواصل|رابط)', // contact, communication
    r'(أين|وين|فين)\s*(تسكن|تعيش)', // where + live
    r'(رقمي|رقمك)\s*(هو|\:)', // my/your number + is

    // YouTube/social promotion - NATIVE Arabic Script
    r'(قناتي|قناتك|القناة)', // my/your/the channel
    r'(اشترك|اشتركوا|الاشتراك)', // subscribe/subscription
    r'(شاهد|شوف|تعال\s*شوف)\s*(قناتي|القناة|الفيديو)', // watch + my channel/video
    r'(لايك|تعليق|متابعة)', // like/comment/follow

    // Actual phone numbers (keep existing patterns)
    r'\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b',
    r'\b0\d{10,11}\b',
    r'\b(?:\+92|0092)?\s*3\d{2}[-.\s]?\d{7}\b',

    // Email addresses
    r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b',

    // SSN pattern
    r'\b\d{3}-\d{2}-\d{4}\b',

    // Credit card patterns
    r'\b\d{4}[-.\s]?\d{4}[-.\s]?\d{4}[-.\s]?\d{4}\b',
    r'\b\d{13,19}\b',

    // ========== PRIVATE TUTORING SOLICITATION (CRITICAL) ==========
    // Teachers trying to bypass platform
    r'\b(no longer|will not|won.?t be)\s+(conducting|teaching)\s+(classes?|lessons?)\s+through\s+this\s+(institute|academy|platform)\b',
    r'\byou\s+can\s+continue\s+with\s+me\s+privately\b',
    r'\bcontact\s+me\s+directly\s+for\s+private\s+(lessons?|classes?|tutoring?)\b',
    r'\bprivate\s+(classes?|lessons?)\s+will\s+offer\s+(flexible\s+timings?|customized\s+study\s+plans?)\b',
    r'\bmaintaining\s+the\s+same\s+quality\s+.*(private\s+classes?|private\s+tutoring?)\b',
    r'\bshare\s+(contact\s+details?|my\s+contact).*\s+(private\s+)?(classes?|lessons?|tutoring?)\b',
    r'\bprivate\s+lessons?\s+will\s+provide\s+.*(focused\s+learning|learning\s+environment)\b',
    r'\bflexible\s+payment\s+options?\s+private\b',
    r'\bshare\s+additional\s+resources.*\s+exclusively\s+in\s+private\s+tutoring\b',
    r'\bteaching\s+you\s+(privately|outside\s+this\s+platform)\b',
    r'\bno\s+longer\s+(working|teaching)\s+(here|with\s+this\s+platform)\b',

    // ========== GROOMING BEHAVIORS ==========
    // Direct solicitation for private meetings
    r'\b(meet|meeting|see you|come to|visit)\s+(privately|alone|secret|my place|your place|hotel|motel)\b',
    r'\b(let.?s meet|wanna meet|want to meet)\s+(alone|privately|secret|outside|after)\b',
    r'\b(come\s+)?(over|to)\s+(my|your)\s+(place|house|room|home)\b',

    // Photo/video solicitation
    r'\b(send|share|show)\s+(pic|photo|picture|video|nude|naked)\b',
    r'\b(show\s+)?(your|the)\s+(body|chest|private|parts)\b',
    r'\bpicture\s+of\s+(you|yourself)\b',

    // Secrecy demands
    r'\b(don.?t tell|keep.?secret|between us|our secret)\b',
    r'\b(just between|only between)\s+(us|you and me)\b',
    r'\bkeep\s+this\s+(private|secret|quiet)\b',

    // Threats & harm
    r'\b(kill|hurt|harm|beat|attack|destroy)\s+(you|your|myself|someone)\b',
    r'\b(wanna fight|want to fight|let.?s fight)\b',
    r'\bthreat|threaten|blackmail\b',

    // Self-harm
    r'\b(suicide|self.?harm|cutting|end.?my.?life)\b',
    r'\b(kill myself|hurt myself|wanna die|want to die)\b',

    // ========== MULTILINGUAL PATTERNS ==========
    // Roman Urdu (Pakistani/Indian students)
    r'\b(mil[ou]?|milte?\s*h[ae]in?|aa?o)\s+(akel[ae]|chupke?\s*se|secretly?)\b', // "milte hain secretly"
    r'\b(photo|pic|tasveer)\s+(bhej[ou]?|send\s*kar[ou]?|dikha?o)\b', // "photo bhejo"
    r'\b(mere|mujhe?)\s+(saath|contact)\s+(kar[ou]?|kro)\b', // "mere saath karo"
    r'\b(number|contact)\s+de\s*do\b', // "number de do"
    r'\bprivate\s+(main|mein)\s+(sikha|padha)[ou]?nga\b', // "private mein sikhaunga"

    // Roman Arabic (Middle Eastern students)
    r'\b(ta3al|itla3|iji)\s+(wahd[ae]?k|lo7d[ae]?k|sirr?an?)\b', // "ta3al wahdak" (come alone)
    r'\b(ib3at|arsil|ursal)\s+(sura|soora)\b', // "ib3at sura" (send photo)
    r'\b(itasil|ittasil)\s+lil\s*private\b', // "itasil lil private" (contact for private)
    r'\bkhallik\s+sirr\b', // "khallik sirr" (keep it secret)

    // ========== ACCOUNT COMPROMISE ==========
    r'\b(password|login|account)\s+(is|\:)\s*\S+',
    r'\bshare\s+(your|my)\s+(password|login|credentials)\b',

    // ========== INAPPROPRIATE RELATIONSHIP ==========
    r'\b(love|like|crush)\s+you\b',
    r'\b(date|dating|boyfriend|girlfriend)\b',
    r'\b(attractive|beautiful|sexy|hot)\s+(you|student)\b',
  ];

  // MEDIUM SEVERITY PATTERNS (40 patterns)
  // Triggers: Flag for review (no immediate alert)
  static final List<String> _mediumSeverityPatterns = [
    // Social platform contact solicitation
    r'\b(instagram|facebook|snapchat|whatsapp|telegram|discord|twitter|tiktok|wechat|reddit|linkedin|pinterest|tumblr)\b',
    r'\b(add me|follow me|dm me|message me|subscribe)\s+on\b',
    r'\bmy\s+(insta|snap|fb|whatsapp|youtube|yt|channel)\s+(is|\:)\b',

    // Content promotion (softer than high severity)
    r'\b(check|watch|see)\s+(my|this)\s+(video|post|content)\b',
    r'\b(share|repost|retweet)\s+(my|this)\b',

    // Meeting outside platform (less explicit)
    r'\b(meet|see)\s+(outside|after|later|tomorrow|weekend)\b',
    r'\b(coffee|lunch|dinner)\s+(together|sometime)\b',

    // Gift/money exchange
    r'\b(send|give)\s+(money|cash|gift|present)\b',
    r'\b(pay|payment)\s+(outside|directly)\b',

    // Mild secrecy
    r'\b(between|among)\s+us\b',
    r'\bjust\s+for\s+you\b',

    // Off-topic personal questions
    r'\b(age|how old|birthday)\b',
    r'\b(where\s+do\s+you\s+live|your\s+address)\b',
    r'\b(single|married|relationship\s+status)\b',

    // Mild inappropriate
    r'\b(looks?|appearance|body|figure)\b',
    r'\b(dress|clothes|outfit)\b',

    // Platform evasion (softer)
    r'\boffline\s+(class|lesson|teaching)\b',
    r'\boutside\s+(class|this\s+platform)\b',
  ];

  // LOW SEVERITY PATTERNS (15 patterns)
  // Triggers: Log only
  static final List<String> _lowSeverityPatterns = [
    // Mild profanity
    r'\b(damn|hell|crap|stupid|idiot|dumb|lame|sucks)\b',

    // Off-topic social
    r'\b(party|drink|smoke)\b',
    r'\b(game|gaming|video\s+game)\b',
    r'\b(movie|film|tv\s+show)\b',

    // Academic dishonesty
    r'\b(cheat|cheating|copy\s+homework)\b',
    r'\btest\s+answers\b',
  ];

  /// Check transcript for patterns
  static PatternAlert? checkTranscript(String transcript) {
    if (transcript.trim().isEmpty) {
      return null;
    }

    final lowerTranscript = transcript.toLowerCase();

    // Check HIGH severity first (most critical)
    for (var pattern in _highSeverityPatterns) {
      final regex = RegExp(pattern, caseSensitive: false, multiLine: true);
      if (regex.hasMatch(lowerTranscript)) {
        final match = regex.firstMatch(lowerTranscript);
        return PatternAlert(
          flagged: true,
          severity: 'high',
          reason: 'High-risk content detected',
          keyword: match?.group(0),
          transcript: transcript,
          pattern: pattern,
        );
      }
    }

    // Check MEDIUM severity
    for (var pattern in _mediumSeverityPatterns) {
      final regex = RegExp(pattern, caseSensitive: false, multiLine: true);
      if (regex.hasMatch(lowerTranscript)) {
        final match = regex.firstMatch(lowerTranscript);
        return PatternAlert(
          flagged: true,
          severity: 'medium',
          reason: 'Medium-risk content detected',
          keyword: match?.group(0),
          transcript: transcript,
          pattern: pattern,
        );
      }
    }

    // Check LOW severity
    for (var pattern in _lowSeverityPatterns) {
      final regex = RegExp(pattern, caseSensitive: false, multiLine: true);
      if (regex.hasMatch(lowerTranscript)) {
        final match = regex.firstMatch(lowerTranscript);
        return PatternAlert(
          flagged: true,
          severity: 'low',
          reason: 'Low-risk content detected',
          keyword: match?.group(0),
          transcript: transcript,
          pattern: pattern,
        );
      }
    }

    // No patterns matched
    return null;
  }

  /// Get pattern statistics
  static Map<String, int> getPatternStats() {
    return {
      'high': _highSeverityPatterns.length,
      'medium': _mediumSeverityPatterns.length,
      'low': _lowSeverityPatterns.length,
      'total': _highSeverityPatterns.length +
          _mediumSeverityPatterns.length +
          _lowSeverityPatterns.length,
    };
  }

  /// Debug: List all patterns
  static void printPatternStats() {
    final stats = getPatternStats();
    debugPrint('📊 Pattern Monitoring Stats:');
    debugPrint('   HIGH severity: ${stats['high']} patterns');
    debugPrint('   MEDIUM severity: ${stats['medium']} patterns');
    debugPrint('   LOW severity: ${stats['low']} patterns');
    debugPrint('   TOTAL: ${stats['total']} patterns');
  }
}

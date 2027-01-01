package kr.quizpop.studio;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.regex.Pattern;

/** Only counts survive a pass through the message list. No raw text in the result. */
final class Clues {
    static final int MAX = 100;
    static final String[] KEYS = {"laugh","short","question","emoji","meet","food","game","school"};
    static final Pattern SKIP = Pattern.compile(
        "\\d{4}|https?://|www\\.|@|인증|로그인|비밀|비번|입금|송금|계좌|은행|카드|승인|결제|송장|택배|진료|내원|병원|처방|질환|수술|자해|우울|자살|상담|부고|광고|[Oo][Tt][Pp]|verification|password|\\[web발신\\]",Pattern.CASE_INSENSITIVE);
    static final Pattern[] FLAGS = {
        Pattern.compile("[ㅋㅎ]{2,}|하하|푸핫|히히|웃겨"),
        Pattern.compile("^.{1,3}$"),
        Pattern.compile("[?？]|어디야|뭐해|할래|맞지|어때"),
        Pattern.compile("[\\x{1F300}-\\x{1FAFF}❤♡♥★]|\\^\\^|[ㅠㅜ]{2,}|:\\)"),
        Pattern.compile("약속|도착|만나|가는\\s*중|출발|몇\\s*시|어디야|기다려|정류장|나왔어|늦어"),
        Pattern.compile("메뉴|점심|저녁|밥|급식|먹[을자어었나고]|피자|치킨|떡볶이|라면|마라탕|탕후루|카페|햄버거|김밥|간식|배달|디저트"),
        Pattern.compile("게임|한\\s*판|겜|랭크|접속|로블록스|마크하|브롤|파티원|듀오|롤하|보스전|레벨업"),
        Pattern.compile("학교|학원|숙제|과제|시험|수업|선생님|쌤|준비물|수행평가|시간표|등교|하교|방학")
    };
    int used;
    final int[] counts = new int[KEYS.length];
    void add(String text) {
        if (text==null || text.length()>1000 || used>=MAX) return;
        String s=text.trim().toLowerCase(Locale.ROOT);
        if(s.isEmpty() || SKIP.matcher(s).find() || !s.matches("(?s).*[^\\s\\d.-].*")) return;
        used++;
        for(int i=0;i<FLAGS.length;i++) if(FLAGS[i].matcher(s).find()) counts[i]++;
    }
    static String alias(String text) {
        String s = text==null ? "" : text.replaceAll("[^\\p{L}\\p{M} ]","").trim().replaceAll(" +"," ");
        if(s.isEmpty()) return "친구";
        return s.substring(0,s.offsetByCodePoints(0,Math.min(12,s.codePointCount(0,s.length()))));
    }
    // Exact addresses only. Never use a suffix or a substring to match two contacts.
    static String[] formats(String address) {
        String n=address==null?"":address.trim().replaceAll("[() .-]","");
        LinkedHashSet<String> numbers=new LinkedHashSet<>();
        if (!n.matches("\\+?\\d{8,15}")) return new String[0];
        numbers.add(address.trim());
        numbers.add(n);
        if(n.startsWith("+82")) n="0"+n.substring(3).replaceFirst("^0","");
        if(n.matches("01[016789]\\d{7,8}")) {
            numbers.add(n);
            numbers.add("+82"+n.substring(1));
            String mid=n.substring(3,n.length()-4),end=n.substring(n.length()-4);
            for(String sep:new String[]{"-"," "}) {
                numbers.add(n.substring(0,3)+sep+mid+sep+end);
                numbers.add("+82"+sep+n.substring(1,3)+sep+mid+sep+end);
            }
        }
        return numbers.toArray(new String[0]);
    }
}

package kr.quizpop.studio;
import java.util.Arrays;
public class CluesTest {
    static void check(boolean ok){ if(!ok) throw new AssertionError(); }
    public static void main(String[] args) {
        Clues one=new Clues(),two=new Clues();
        one.add("ㅋㅋㅋㅋ 어디야?");
        one.add("ㅎㅎ");
        one.add("피자 먹을래? 😆");
        one.add("인증번호 222222 ㅋㅋ");
        one.add("카드 승인 떡볶이");
        one.add("병원 도착했어");
        two.add("숙제 끝나고 게임 한 판?");
        check(one.used==3 && two.used==1);
        check(Arrays.equals(one.counts,new int[]{2,1,2,1,1,1,0,0}));
        check(Arrays.equals(two.counts,new int[]{0,0,1,0,0,0,1,1}));
        check(Clues.alias("010-0000-0000").equals("친구"));
        check(Clues.alias("별☆이🙂").equals("별이"));
        check(Clues.formats("은행").length==0);
        check(Arrays.asList(Clues.formats("+82 10 0000 0000")).contains("010-0000-0000"));
        check(!Arrays.asList(Clues.formats("01000000000")).contains("01000000001"));
        for(int i=0;i<222;i++) two.add("시험");
        check(two.used==100 && two.counts[7]==100);
        System.out.println("Clues OK");
    }
}

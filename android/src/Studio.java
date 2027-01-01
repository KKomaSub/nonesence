package kr.quizpop.studio;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.Telephony.Sms;
import android.speech.tts.*;
import android.text.*;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class Studio extends Activity {
    private static final String HOME="https://quiz.invalid/";
    private static final int PICK=21, READ=22;
    private WebView page;
    private TextToSpeech voice;
    private boolean ready, started, closed, reading, active;
    private final Handler ui=new Handler(Looper.getMainLooper());
    private final ExecutorService reader=Executors.newSingleThreadExecutor();
    private String[] pendingNumbers;
    private String pendingAlias;
    private CancellationSignal cancelRead;
    private AlertDialog dialog;
    private int epoch;
    private final Runnable erase=()->{
        if(!active) { clearInput(); js("erase"); }
    };

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(25,14,55));
        if(Build.VERSION.SDK_INT>=35) frame.setOnApplyWindowInsetsListener((v,i)->{
            android.graphics.Insets b=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(b.left,b.top,b.right,b.bottom);
            return WindowInsets.CONSUMED;
        });
        page=new WebView(this);
        page.setBackgroundColor(Color.rgb(25,14,55));
        page.setSaveEnabled(false);
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        frame.addView(page);
        setContentView(frame);
        WebSettings s=page.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setBlockNetworkLoads(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptCookie(false);
        page.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                String u=r.getUrl().toString();
                if (u.startsWith(HOME)) {
                    String p=u.substring(HOME.length());
                    if(p.matches("[a-z-]+\\.(html|js|css|svg)")) try {
                        String mime=p.endsWith(".html")?"text/html":p.endsWith(".js")?"text/javascript":p.endsWith(".css")?"text/css":"image/svg+xml";
                        return new WebResourceResponse(mime,"utf-8",getAssets().open(p));
                    } catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","utf-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        page.addJavascriptInterface(new Host(),"Stage");
        page.loadUrl(HOME+"index.html");
        try { voice=new TextToSpeech(this,result->ui.post(()->initVoice(result))); }
        catch(RuntimeException ignored){started=true;}
    }

    private void js(String method, Object... args) {
        if(closed) return;
        String data=new org.json.JSONArray(Arrays.asList(args)).toString().replace("\u2028","\\u2028").replace("\u2029","\\u2029");
        page.evaluateJavascript("window.Show && window.Show."+method+".apply(null,"+data+")",null);
    }
    private void initVoice(int status) {
        started=true;
        if(closed || status!=TextToSpeech.SUCCESS || voice==null) return;
        try {
            Voice best=null;
            for(Voice v:voice.getVoices()) {
                if(!v.getLocale().getLanguage().equals("ko") || v.isNetworkConnectionRequired()
                        || (v.getFeatures()!=null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) continue;
                if(best==null || best.getQuality()<v.getQuality()) best=v;
            }
            if(best==null || voice.setVoice(best)!=TextToSpeech.SUCCESS) return;
            voice.setSpeechRate(1.03f);
            voice.setPitch(1.05f);
            voice.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                public void onStart(String id){}
                public void onDone(String id){ui.post(()->js("spoken",id,true));}
                public void onError(String id){ui.post(()->js("spoken",id,false));}
            });
            ready=true;
        } catch(RuntimeException ignored){ ready=false; }
    }
    private int speechId=-1;
    private void stopAudio(){
        speechId=-1;
        if(ready) voice.stop();
    }
    private void speakNow(String text,int id,int retries) {
        if(closed || speechId!=id) return;
        if(!started && retries>0){ui.postDelayed(()->speakNow(text,id,retries-1),150);return;}
        if(!active || !ready || text.length()>600 ||
            voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,String.valueOf(id))==TextToSpeech.ERROR)
            js("spoken",String.valueOf(id),false);
    }
    public final class Host {
        @JavascriptInterface public void speak(String text,int id){
            ui.post(()->{ speechId=id; speakNow(text,id,15); });
        }
        @JavascriptInterface public void stop(){ ui.post(Studio.this::stopAudio); }
        @JavascriptInterface public void pick(){ ui.post(()->{ if(active && !reading) pickContact(); }); }
        @JavascriptInterface public void manual(){ ui.post(()->{ if(active && !reading) form("",null,""); }); }
        @JavascriptInterface public void release(){ ui.post(()->{ clearInput(); getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE); }); }
        @JavascriptInterface public void protect(){ ui.post(()->getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE)); }
        @JavascriptInterface public void exit(){ ui.post(()->finish()); }
        @JavascriptInterface public void online(){ ui.post(()->{
            try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("https://nonesence.pages.dev/")));}
            catch(ActivityNotFoundException e){ notice("웹 브라우저를 열 수 없어요."); }
        }); }
    }
    private void notice(String text){ Toast.makeText(this,text,Toast.LENGTH_LONG).show(); }
    private void clearInput() {
        epoch++;
        if(cancelRead!=null) cancelRead.cancel();
        cancelRead=null;
        if(dialog!=null) dialog.dismiss();
        dialog=null;
        reading=false;
        pendingNumbers=null; pendingAlias=null;
    }
    private void pickContact(){
        Intent i=new Intent(Intent.ACTION_PICK).setType(Phone.CONTENT_TYPE);
        try { startActivityForResult(i,PICK); }
        catch(ActivityNotFoundException e){ form("",null,"연락처 앱이 없어요. 별명으로 시작할 수 있어요."); }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=PICK || result!=RESULT_OK || data==null || data.getData()==null) return;
        Uri selected=data.getData();
        if (!"content".equals(selected.getScheme())) return;
        try(Cursor c=getContentResolver().query(selected,new String[]{Phone.DISPLAY_NAME,Phone.NUMBER},null,null,null)){
            if(c!=null && c.moveToFirst()) {
                String[] numbers=Clues.formats(c.getString(1));
                String label=Clues.alias(c.getString(0));
                form(label,numbers.length==0?null:numbers,numbers.length==0?"이 번호는 문자 자동 분석을 지원하지 않아요.":"");
                return;
            }
        } catch(RuntimeException ignored){}
        form("",null,"이 연락처를 열지 못했어요. 별명을 입력해 주세요.");
    }
    private int dp(int n){return Math.round(getResources().getDisplayMetrics().density*n);}
    private EditText field(String hint,int limit,boolean multi) {
        EditText e=new EditText(this);
        e.setHint(hint);
        e.setTextSize(17);
        e.setSaveEnabled(false);
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        e.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING|EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        e.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS|
            (multi?InputType.TYPE_TEXT_FLAG_MULTI_LINE:0));
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(limit)});
        if(multi) { e.setMinLines(3);e.setMaxLines(6);e.setGravity(Gravity.TOP); }
        return e;
    }
    private void form(String label,String[] numbers,String reason) {
        clearInput();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        boolean auto=numbers!=null;
        LinearLayout box=new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(24),dp(8),dp(24),0);
        TextView info=new TextView(this);
        info.setTextSize(15);
        info.setLineSpacing(dp(3),1);
        info.setTextColor(Color.rgb(61,52,78));
        info.setText((reason.isEmpty()?"":reason+"\n\n")+(auto?
            "동의하면 이 번호와 주고받은 최근 SMS 최대 100건에서 말버릇과 주제만 세요. 시스템 권한은 전체 문자 읽기지만 선택한 번호만 한 번 조회해요. 카톡·RCS·MMS는 제외돼요.":
            "동의하면 직접 넣은 대화에서만 말버릇과 주제를 세요. 민감한 내용은 빼고 한 줄에 문자 한 개씩 넣어 주세요. 비워 두면 별명만 써요.")+
            "\n\n원문·번호는 저장하거나 보내지 않아요. 별명과 분석 결과는 이번 방송에서만 써요.");
        box.addView(info);
        EditText name=field("화면에 쓸 별명",12,false);
        name.setText(label);
        box.addView(name);
        EditText lines=field("문자 붙여넣기 (선택)",20000,true);
        if(!auto) box.addView(lines);
        ScrollView scroll=new ScrollView(this);
        scroll.addView(box);
        AlertDialog.Builder b=new AlertDialog.Builder(this).setTitle(auto?"이 사람의 문자를 분석할까요?":"출연자 직접 추가")
            .setView(scroll).setNegativeButton("취소",null)
            .setPositiveButton(auto?"동의하고 분석":"동의하고 추가",(d,k)->{
                String alias=Clues.alias(name.getText().toString());
                if(auto) askSms(alias,numbers);
                else {
                    Clues clues=new Clues();
                    String[] input=lines.getText().toString().split("\\r?\\n");
                    lines.setText("");
                    for(int j=input.length-1;j>=0 && j>=input.length-Clues.MAX;j--) clues.add(input[j]);
                    deliver(alias,clues);
                }
            });
        if(auto) b.setNeutralButton("직접 입력",(d,k)->form(Clues.alias(name.getText().toString()),null,""));
        dialog=b.create();
        dialog.setOnDismissListener(d->{
            name.setText(""); lines.setText("");
            if(dialog==d) dialog=null;
        });
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN|WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        dialog.show();
    }
    private void askSms(String alias,String[] numbers){
        pendingNumbers=numbers; pendingAlias=alias;
        if(checkSelfPermission(Manifest.permission.READ_SMS)==PackageManager.PERMISSION_GRANTED) readOnce();
        else try { requestPermissions(new String[]{Manifest.permission.READ_SMS},READ); }
        catch(RuntimeException e){ denied(); }
    }
    private void denied(){
        if(pendingAlias!=null) form(pendingAlias,null,"문자 접근이 허용되지 않았어요. 직접 넣거나 별명만 써도 돼요.");
    }
    @Override public void onRequestPermissionsResult(int request,String[] names,int[] grants){
        super.onRequestPermissionsResult(request,names,grants);
        if(request==READ && pendingAlias!=null) {
            if(grants.length>0 && grants[0]==PackageManager.PERMISSION_GRANTED) readOnce();
            else denied();
        }
    }
    private void readOnce(){
        final String[] nums=pendingNumbers;
        final String alias=pendingAlias;
        pendingNumbers=null; pendingAlias=null;
        if(nums==null || nums.length==0 || alias==null || closed) return;
        final int run=++epoch;
        reading=true;
        final CancellationSignal signal=new CancellationSignal();
        cancelRead=signal;
        dialog=new AlertDialog.Builder(this).setTitle("대화 소재를 찾고 있어요")
            .setNegativeButton("취소",(d,k)->clearInput()).setOnCancelListener(d->clearInput()).show();
        String in=TextUtils.join(",",Collections.nCopies(nums.length,"?"));
        String filter=Sms.ADDRESS+" IN ("+in+") AND "+Sms.TYPE+" IN (1,2)";
        reader.execute(()->{
            Clues clues=new Clues();
            try(Cursor c=getContentResolver().query(Sms.CONTENT_URI,new String[]{Sms.BODY},filter,nums,Sms.DATE+" DESC",signal)){
                if(c!=null) for(int i=0;i<Clues.MAX && !signal.isCanceled() && c.moveToNext();i++) clues.add(c.getString(0));
            } catch(RuntimeException ignored) {
                ui.post(()->{if(epoch==run && !closed) form(alias,null,"문자함을 읽을 수 없어요. 원하는 대화만 직접 넣어 주세요.");});
                return;
            }
            ui.post(()->{
                if(epoch!=run || closed) return;
                if(clues.used==0) form(alias,null,"분석할 일반 SMS가 없어요. 직접 넣거나 별명만 써도 돼요.");
                else deliver(alias,clues);
            });
        });
    }
    private void deliver(String name,Clues clues){
        clearInput();
        Map<String,Object> item=new HashMap<>();
        item.put("name",name);
        item.put("used",clues.used);
        for(int i=0;i<Clues.KEYS.length;i++) item.put(Clues.KEYS[i],clues.counts[i]);
        js("guest",new JSONObject(item));
    }
    @Override public void onBackPressed(){js("back");}
    @Override protected void onPause(){
        active=false; stopAudio();
        js("pause");
        page.onPause();
        super.onPause();
    }
    @Override protected void onStop(){ super.onStop(); ui.postDelayed(erase,120000); }
    @Override protected void onResume(){
        super.onResume();
        active=true;
        ui.removeCallbacks(erase);
        page.onResume();
        js("resume");
    }
    @Override protected void onDestroy(){
        closed=true; clearInput(); ui.removeCallbacksAndMessages(null);
        reader.shutdownNow();
        if(voice!=null){voice.stop();voice.shutdown();}
        page.removeJavascriptInterface("Stage");
        ((ViewGroup)page.getParent()).removeView(page);
        page.destroy();
        super.onDestroy();
    }
}

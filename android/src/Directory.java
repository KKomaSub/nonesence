package kr.quizpop.studio;

import android.content.ContentResolver;
import android.database.Cursor;
import android.os.CancellationSignal;
import android.provider.ContactsContract.Contacts;
import android.provider.ContactsContract.CommonDataKinds.Phone;
import android.provider.Telephony.Sms;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/** One in-memory snapshot. Only the caller's selection can be queried for SMS. */
final class Directory {
    private static final int BATCH = 300;
    private static final String ORDER = Sms.DATE+" DESC, "+Sms._ID+" DESC";
    private static final Pattern EMAIL = Pattern.compile("[^\\s<>(),;]+\\s*@\\s*[^\\s<>(),;]+");
    private static final Pattern OTHER = Pattern.compile("[^\\p{L}\\p{M}\\p{Nd}]+");
    private static final Pattern DIGITS = Pattern.compile("\\p{Nd}");
    private final ArrayList<Person> people = new ArrayList<>();

    private static final class Person {
        final int id;
        final String name;
        final Set<String> numbers = new LinkedHashSet<>();
        Person(int id, String name) { this.id=id; this.name=name; }

        JSONObject summary(Clues clues) {
            Map<String,Object> item = new LinkedHashMap<>();
            item.put("id", id);
            item.put("name", name);
            item.put("used", clues == null ? 0 : clues.used);
            if (clues != null) for (int i=0; i<Clues.KEYS.length; i++)
                item.put(Clues.KEYS[i], clues.counts[i]);
            return new JSONObject(item);
        }
    }

    // Keep short team / class numbers. Mask number-only display names and phone digits
    // even when a contacts app has inserted spaces, punctuation or invisible characters.
    private static String label(String raw) {
        if (raw == null || raw.length()>4096) return "친구";
        String name = Normalizer.normalize(raw, Normalizer.Form.NFKC);
        name = EMAIL.matcher(name).replaceAll(" ");
        if (name.contains("@")) return "친구";
        int digits=0;
        for (int i=0; i<name.length();) {
            int cp=name.codePointAt(i);
            if (Character.isDigit(cp)) digits++;
            i+=Character.charCount(cp);
        }
        if (digits>=6) name=DIGITS.matcher(name).replaceAll(" ");
        name=OTHER.matcher(name).replaceAll(" ").trim();
        if (name.isEmpty() || !name.matches(".*\\p{L}.*")) return "친구";
        return name.substring(0,name.offsetByCodePoints(0,Math.min(24,name.codePointCount(0,name.length())))).trim();
    }

    // This key is used only to exclude collisions, never to broaden the SMS query.
    private static String canonical(String address) {
        String s=address.trim().replaceAll("[() .-]","");
        if (s.startsWith("+82")) s="0"+s.substring(3).replaceFirst("^0","");
        return s;
    }

    private static Cursor checked(Cursor c) {
        if (c==null) throw new IllegalStateException("Provider returned no cursor");
        return c;
    }

    static Directory load(ContentResolver cr, CancellationSignal signal) {
        if (signal==null) signal=new CancellationSignal();
        signal.throwIfCanceled();
        Directory d=new Directory();
        Map<Long,Person> links=new HashMap<>();
        Map<String,Integer> seen=new HashMap<>();
        try (Cursor c=checked(cr.query(Contacts.CONTENT_URI,
                new String[]{Contacts._ID,Contacts.DISPLAY_NAME},null,null,Contacts.SORT_KEY_PRIMARY+" ASC, "+Contacts._ID+" ASC",signal))) {
            while (c.moveToNext()) {
                signal.throwIfCanceled();
                if (c.isNull(0)) continue;
                long key=c.getLong(0);
                if (links.containsKey(key)) continue;
                String name=label(c.getString(1));
                int n=seen.getOrDefault(name,0)+1;
                seen.put(name,n);
                Person p=new Person(d.people.size()+1,n==1 ? name : name+" ("+n+")");
                d.people.add(p);
                links.put(key,p);
            }
        }
        signal.throwIfCanceled();
        Map<String,Integer> owners=new HashMap<>();
        try (Cursor c=checked(cr.query(Phone.CONTENT_URI,
                new String[]{Phone.CONTACT_ID,Phone.NUMBER},null,null,null,signal))) {
            while (c.moveToNext()) {
                signal.throwIfCanceled();
                Person p=c.isNull(0) ? null : links.get(c.getLong(0));
                String number=c.getString(1);
                if (number==null || number.length()>128) continue;
                String[] variants=Clues.formats(number);
                if (variants.length==0) continue;
                String key=canonical(number);
                int id=p==null ? 0 : p.id;
                Integer old=owners.get(key);
                owners.put(key,old==null || old==id ? id : 0);
                if (p!=null) Collections.addAll(p.numbers,variants);
            }
        }
        for (Person p:d.people) {
            signal.throwIfCanceled();
            p.numbers.removeIf(s -> owners.getOrDefault(canonical(s),0)!=p.id);
        }
        signal.throwIfCanceled();
        return d;
    }

    int size() { return people.size(); }

    JSONArray publicList() {
        JSONArray list=new JSONArray();
        for (Person p:people) list.put(p.summary(null));
        return list;
    }

    JSONArray analyze(ContentResolver cr, int[] ids, CancellationSignal signal) {
        if (signal==null) signal=new CancellationSignal();
        signal.throwIfCanceled();
        LinkedHashMap<Person,Clues> selected=new LinkedHashMap<>();
        if (ids!=null) for (int id:ids) {
            signal.throwIfCanceled();
            if (id>0 && id<=people.size()) selected.putIfAbsent(people.get(id-1),new Clues());
        }
        // Group all numbers of the same person in one descending date stream.
        Map<String,Clues> batch=new LinkedHashMap<>();
        for (Map.Entry<Person,Clues> e:selected.entrySet()) {
            signal.throwIfCanceled();
            Set<String> numbers=e.getKey().numbers;
            if (numbers.size()+batch.size()>BATCH) {
                readBatch(cr,batch,signal);
                batch.clear();
            }
            if (numbers.size()>BATCH) readMany(cr,numbers,e.getValue(),signal);
            else for (String s:numbers) batch.put(s,e.getValue());
        }
        readBatch(cr,batch,signal);
        JSONArray results=new JSONArray();
        for (Map.Entry<Person,Clues> e:selected.entrySet()) {
            signal.throwIfCanceled();
            results.put(e.getKey().summary(e.getValue()));
        }
        signal.throwIfCanceled();
        return results;
    }

    private static String filter(int count) {
        return Sms.ADDRESS+" IN ("+String.join(",",Collections.nCopies(count,"?"))+") AND "+Sms.TYPE+" IN (1,2)";
    }

    private static void readBatch(ContentResolver cr, Map<String,Clues> batch, CancellationSignal signal) {
        if (batch.isEmpty()) return;
        signal.throwIfCanceled();
        Map<Clues,Integer> remaining=new HashMap<>();
        for (Clues clues:batch.values()) remaining.put(clues,Clues.MAX);
        try (Cursor c=checked(cr.query(Sms.CONTENT_URI,new String[]{Sms.ADDRESS,Sms.BODY},
                filter(batch.size()),batch.keySet().toArray(new String[0]),ORDER,signal))) {
            while (!remaining.isEmpty() && c.moveToNext()) {
                signal.throwIfCanceled();
                Clues clues=batch.get(c.getString(0));
                Integer n=remaining.get(clues);
                if (n==null) continue;
                // Count every row toward the cap, including excluded or sensitive texts.
                if (n==1) remaining.remove(clues); else remaining.put(clues,n-1);
                clues.add(c.getString(1));
            }
        }
    }

    // A contact with hundreds of variants can span queries. Merge metadata first,
    // then request just its latest MAX rows, still restricted to selected numbers.
    private static void readMany(ContentResolver cr, Set<String> numbers, Clues clues, CancellationSignal signal) {
        List<String> all=new ArrayList<>(numbers);
        TreeMap<Long,TreeMap<Long,String>> rows=new TreeMap<>();
        int count=0;
        for (int start=0;start<all.size();start+=BATCH) {
            signal.throwIfCanceled();
            List<String> part=all.subList(start,Math.min(start+BATCH,all.size()));
            try (Cursor c=checked(cr.query(Sms.CONTENT_URI,new String[]{Sms.ADDRESS,Sms.DATE,Sms._ID},
                    filter(part.size()),part.toArray(new String[0]),ORDER,signal))) {
                for (int i=0;i<Clues.MAX && c.moveToNext();i++) {
                    signal.throwIfCanceled();
                    String address=c.getString(0);
                    if (!part.contains(address)) continue;
                    TreeMap<Long,String> group=rows.computeIfAbsent(c.getLong(1),k->new TreeMap<>());
                    if (group.put(c.getLong(2),address)==null && ++count>Clues.MAX) {
                        TreeMap<Long,String> oldest=rows.firstEntry().getValue();
                        oldest.pollFirstEntry();
                        if (oldest.isEmpty()) rows.pollFirstEntry();
                        count--;
                    }
                }
            }
        }
        if (rows.isEmpty()) return;
        Map<Long,String> chosen=new HashMap<>();
        for (Map<Long,String> group:rows.values()) chosen.putAll(group);
        List<String> args=new ArrayList<>(new LinkedHashSet<>(chosen.values()));
        String where=filter(args.size())+" AND "+Sms._ID+" IN ("+String.join(",",Collections.nCopies(chosen.size(),"?"))+")";
        for (long id:chosen.keySet()) args.add(Long.toString(id));
        signal.throwIfCanceled();
        try (Cursor c=checked(cr.query(Sms.CONTENT_URI,new String[]{Sms.ADDRESS,Sms._ID,Sms.BODY},
                where,args.toArray(new String[0]),ORDER,signal))) {
            while (!chosen.isEmpty() && c.moveToNext()) {
                signal.throwIfCanceled();
                String expected=chosen.remove(c.getLong(1));
                if (expected!=null && expected.equals(c.getString(0))) clues.add(c.getString(2));
            }
        }
    }
}

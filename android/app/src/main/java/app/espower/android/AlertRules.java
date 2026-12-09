package app.espower.android;
import java.time.*;
final class AlertRules {
    static boolean fresh(long received,long now){return received>0&&received<=now+5000&&now-received<90000;}
    static boolean scheduleDue(String time,int dayMask,long now,long previous){
        ZonedDateTime local=Instant.ofEpochMilli(now).atZone(ZoneId.of("America/Managua"));
        for(int offset=0;offset<=1;offset++) {
            ZonedDateTime due=local.minusDays(offset).with(LocalTime.parse(time));
            int day=due.getDayOfWeek().getValue()%7;
            long instant=due.toInstant().toEpochMilli();
            if((dayMask&(1<<day))!=0&&instant<=now&&instant>Math.max(previous,now-30*60*1000L))return true;
        }
        return false;
    }
}

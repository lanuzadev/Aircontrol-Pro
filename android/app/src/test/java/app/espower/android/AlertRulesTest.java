package app.espower.android;
import org.junit.Test;
import static org.junit.Assert.*;
import java.time.Instant;
public class AlertRulesTest {
    @Test public void staleAndFutureReadings(){long now=1000000;assertTrue(AlertRules.fresh(now-10000,now));assertFalse(AlertRules.fresh(now-90000,now));assertFalse(AlertRules.fresh(0,now));assertFalse(AlertRules.fresh(now+6000,now));}
    @Test public void schedulesUseNicaraguaAndNoDuplicates(){long now=Instant.parse("2026-10-13T04:10:00Z").toEpochMilli();assertTrue(AlertRules.scheduleDue("22:00",1<<1,now,now-15*60000));assertFalse(AlertRules.scheduleDue("22:00",1<<1,now,now));assertFalse(AlertRules.scheduleDue("22:00",1<<2,now,now-15*60000));assertFalse(AlertRules.scheduleDue("21:00",1<<1,now,now-2*3600000));}
    @Test public void scheduleAcrossMidnight(){long now=Instant.parse("2026-10-13T06:05:00Z").toEpochMilli();assertTrue(AlertRules.scheduleDue("23:59",1<<1,now,now-15*60000));}
}

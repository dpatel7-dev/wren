// Who Miles doesn't let in: companies whose whole job on somebody else's page is showing ads or following you around.
// A name covers everything under it. Things pages need to work (logins, payments, videos, fonts) aren't here.
export const HOSTS = `
doubleclick.net googlesyndication.com googleadservices.com google-analytics.com googletagservices.com adservice.google.com pagead2.googlesyndication.com
amazon-adsystem.com adsystem.com adnxs.com adsrvr.org criteo.com criteo.net rubiconproject.com pubmatic.com openx.net casalemedia.com indexww.com taboola.com outbrain.com
smartadserver.com sharethrough.com triplelift.com 3lift.com 33across.com bidswitch.net contextweb.com lijit.com sovrn.com gumgum.com teads.tv media.net yieldmo.com yieldlab.net
adform.net adroll.com advertising.com adtechus.com adcolony.com adsafeprotected.com moatads.com doubleverify.com serving-sys.com flashtalking.com innovid.com spotxchange.com spotx.tv
springserve.com tremorhub.com unrulymedia.com undertone.com videohub.tv zemanta.com zedo.com revcontent.com mgid.com adblade.com content.ad propellerads.com popads.net popcash.net
adsterra.com exoclick.com juicyads.com trafficjunky.net clickadu.com hilltopads.net onclickads.net adskeeper.com adcash.com bidvertiser.com infolinks.com buysellads.com carbonads.net
scorecardresearch.com quantserve.com quantcount.com chartbeat.com chartbeat.net hotjar.com hotjar.io fullstory.com mouseflow.com crazyegg.com luckyorange.com clarity.ms inspectlet.com smartlook.com
mixpanel.com amplitude.com segment.io segment.com heap.io heapanalytics.com kissmetrics.com omtrdc.net demdex.net everesttech.net 2o7.net
bluekai.com bkrtx.com krxd.net exelator.com eyeota.net agkn.com crwdcntrl.net tapad.com rlcdn.com liveramp.com intentiq.com id5-sync.com pippio.com mathtag.com turn.com bidr.io
rfihub.com simpli.fi dotomi.com emxdgt.com stackadapt.com zeotap.com permutive.com parsely.com cxense.com nr-data.net bounceexchange.com
connect.facebook.net facebook.com/tr ads-twitter.com analytics.twitter.com analytics.tiktok.com ads.linkedin.com px.ads.linkedin.com snap.licdn.com bat.bing.com ct.pinterest.com tr.snapchat.com ads.yahoo.com analytics.yahoo.com gemini.yahoo.com
mc.yandex.ru an.yandex.ru top-fwz1.mail.ru hm.baidu.com cnzz.com statcounter.com histats.com
appsflyer.com adjust.com branch.io kochava.com singular.net onesignal.com pushwoosh.com pushcrew.com
adthrive.com mediavine.com ezoic.net ezojs.com snigelweb.com pub.network freestar.io venatusmedia.com nitropay.com vidoomy.com connatix.com primis.tech ex.co anyclip.com
addthis.com sharethis.com disqusads.com skimresources.com viglink.com narrativ.com getadmiral.com blockadblock.com
`.trim().split(/\s+/).filter(h => !h.includes('/'));

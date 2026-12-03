# The Week Everything Broke: production brief

Channel series: **Root Cause**. Main video about 12 minutes, 16:9, 1080p. One Short, 45 seconds, 9:16.
Fact-checked on 3 December 2026. Publish date: Thursday 17 December 2026, 15:00 UTC.

## Rules for every scene

- The **Narration** blocks below are the script. They are read aloud word for word. Do not reword, reorder, shorten or add to them.
- **Visual** lines are directions for the picture. They are never spoken.
- **On screen** lines are exact figures and quotes to show. Numbers are spoken plainly in the narration and shown exactly on screen.
- **No company logos and no brand marks anywhere**, in scenes or the thumbnail. Use generic icons: an envelope for email, a chat bubble, a plane, a bank building, a cloud, a payroll slip, a router box. Company names may appear as plain text.
- Chapters 3 (FAA) and 4 (Microsoft) are **fully animated**. Chapters 1, 2, 5, 6 and 7 use **stylised mock headline cards and status-page cards with light motion** (slow push-in, a tile dropping, a line drawing). Mock-ups must be original drawings in the video's own style: do not copy the layout, typeface or colours of any real news site or status page, and do not show a real screenshot.
- Photographs are allowed only if openly licensed (Wikimedia Commons, Unsplash, Pexels, or US government public domain). Record the licence and author of each for the description. The studio shows no credits on screen.
- Nothing may state as fact anything that is not in this brief.

## Chapter 1. Cold open (0:00 to 0:30)

Visual: Black screen. A departures board. Every line flips to HOLD, one after another.

Narration:
Friday, November 13th. 3:30 in the afternoon. Across the United States, every plane waiting to take off is ordered to stay on the ground.

Visual: Quick cuts of four generic mock screens: an email app error, a payroll login page, a banking app spinner, a cloud sign-in failure.

Narration:
The day before, Outlook and Teams had gone dark around the world. That evening, Workday went down. On Monday, the banks failed. On Tuesday, Apple.

Five massive failures. Six days. And everyone said the same thing: cyberattack.

Visual: A hooded hacker silhouette appears, then a red X slams across it.

Narration:
They were wrong. I'm an electrical engineer, and this is Root Cause. Let's find out what actually broke.

## Chapter 2. The week on one calendar (0:30 to 1:30)

Visual: A calendar for 12 to 17 November 2026. Each outage drops onto its day as a red tile with a generic icon.

Narration:
Let's put the week on one calendar.

Thursday the 12th: Microsoft 365 goes down worldwide. Outlook, Teams, Exchange, even Copilot.

Friday the 13th: the FAA orders a nationwide ground stop. That same evening, Workday, the system thousands of companies use for payroll and HR, goes offline.

Monday the 16th: Chase customers can't get into their accounts, and people at other big banks report problems too.

Tuesday the 17th: Apple. iCloud sign-in, the App Store, Apple Music.

Visual: Lines start drawing between the tiles, like a conspiracy board.

Narration:
It's easy to see why people panicked. Five giant organizations failing in six days looks like a pattern. Was it one attack? A shared vendor? Some rogue AI?

Visual: The lines snap and fall away.

Narration:
To answer that, we have to take them apart one at a time. And we'll start with the scariest one: the day America's airspace stopped.

## Chapter 3. FAA: the router that grounded a country (1:30 to 5:00)

Fully animated.

Visual: A map of the US covered in tiny plane icons. At 3:30 PM, every plane on the ground freezes. Planes in the air keep moving.

Narration:
At about 3:30 PM Eastern on Friday the 13th, the FAA called a nationwide ground stop. Nothing new could take off. Around three and a half thousand aircraft were already in the air, and every one of them landed safely. But departures stayed frozen until about 8:15 that evening.

On screen: "Ground stop: about 3:30 PM to 8:15 PM ET". "About 3,500 aircraft airborne. All landed safely."
On screen: "About 12,462 flights cancelled that day". Small caption: "FAA: not every cancellation was caused by the ground stop."

Narration:
By the end of the day, more than twelve thousand flights had been cancelled. So what failed?

Visual: Zoom into a network diagram: radar sites, radio sites and air traffic control centers, all joined by lines labelled "FAA Telecommunications Infrastructure".

Narration:
Air traffic control isn't one computer. It's a huge network that links radar sites, radio sites and control centers across the country. If controllers lose that network, they lose their picture of the sky. And when that happens, the safe move is to stop letting new planes into it.

That afternoon, 17 of the 22 big regional control centers started seeing instability on that network.

On screen: "17 of 22 Air Route Traffic Control Centers".

Visual: Two pins drop: a radar site in Amarillo, Texas, and a radio site in El Dorado, Arkansas.

Narration:
The FAA traced the trouble to two places: a radar site in Amarillo, Texas, and a radio site in El Dorado, Arkansas. At El Dorado, a contractor, L3Harris, was installing a new router as part of an upgrade.

And that new router had a feature switched on that the FAA calls a "broadcasting function".

Visual: Animate the storm: one router pulses, and waves of small packets flood outward to older boxes, which flash yellow, then red. A counter reads "1,000 connection attempts every 4 to 5 seconds".

Narration:
The result, in the FAA's words, was a flood of connection attempts: about a thousand every four to five seconds, hitting older equipment on the network.

Here's why that matters. Every connection attempt makes a device do work. It has to read the request, decide what to do, and often reserve a bit of memory to track it. Modern equipment is built to shrug off that kind of noise. A lot of older equipment isn't. Its processors are slower and its memory tables are smaller. Hit it with requests faster than it can clear them, and it starts dropping real traffic, freezing, or rebooting.

Visual: Analogy: one receptionist answering a phone that rings a thousand times every few seconds. The real calls, from controllers, can't get through.

Narration:
Think of a receptionist whose phone rings a thousand times every few seconds. Even if every call is junk, the important calls can't get through.

Visual: Three plain cards appear one by one, each with a generic icon and a short label: "FAA chief: faulty fiber line, change forced through", "Contractor: two router types incompatible", "Router maker: worked as configured". A question mark sits over all three.

Narration:
The FAA still hasn't published a final report on exactly why the broadcasting function produced that flood, so I won't guess at the precise mechanism. But more has come out since. The FAA's administrator told Congress that the fiber line the technician was connecting had a fault, that the change was forced through anyway, and that it set off a cascade on a backup copper line. The contractor blames an incompatibility between two types of routers. And the router's maker says its product worked exactly as configured. Which account is right? We don't know yet.

Visual: The two sites are cut off with a scissors icon. The network turns green again.

Narration:
What we do know is the fix. Engineers blocked traffic from both sites, and the network stabilized. Then the FAA switched off that broadcasting function on the new routers and on more than 60 other Juniper routers, and paused new router installs.

And the FAA found no sign of a cyberattack.

On screen: "Function disabled on 60+ other routers. New installs paused." "FAA: no indication of a cyberattack."

Visual: A clock showing mid-afternoon next to a calendar showing Friday.

Narration:
There's one more lesson here, and it isn't about routers. This was network work on critical infrastructure, done in the middle of a weekday afternoon. The FAA itself says it will reconsider doing maintenance at midday. In engineering, when you make a change matters almost as much as what the change is.

## Chapter 4. Microsoft: the bug that only hits faster hardware (5:00 to 8:00)

Fully animated.

Visual: Back to the calendar. Thursday the 12th lights up. A globe dotted with generic envelope and chat-bubble icons, going grey one by one.

Narration:
Now rewind one day. Thursday, November 12th, about 11:20 in the morning Eastern. Microsoft 365 starts falling over: Outlook, Exchange, Teams and Copilot, for businesses around the world. It takes roughly a day to fully recover.

On screen: "Thu 12 Nov, 11:20 AM ET". "Service restored about 24 hours later. Fully resolved after about 36 hours."

Narration:
Microsoft's own preliminary report says there wasn't one cause. There were three, and they stacked.

Visual: Three blocks drop onto a stack, one at a time, labelled 1, 2 and 3.

Narration:
One: a bug. It came in an update to Microsoft's gateway servers back in July. These are the machines that sit at the front door and route your traffic to the right place. And for more than three months, the bug did nothing at all.

Two: extra traffic. About fifteen hours before the outage, Teams automatically failed over onto Exchange Online's network infrastructure. That's a safety feature working as designed. But it meant those gateways were carrying more load than usual.

Three: less capacity. About 14 percent of the gateway capacity was already offline, for an unrelated reason.

On screen, on the blocks: "1. A bug from a July update", "2. Extra traffic: Teams failover, about 15 hours earlier", "3. About 14% of gateway capacity offline".

Visual: A gauge labelled "Load per gateway" creeps up into the red zone.

Narration:
More traffic, fewer servers to carry it. And under that load, the sleeping bug finally woke up.

Visual: A server grid. Servers flip from green to red in a wave. Counter: "80%+ unresponsive". Timer: "under 2 hours".

Narration:
At the worst point, more than 80 percent of the gateway servers stopped responding. The failure spread across the whole fleet in under two hours. The safeguards meant to keep a problem inside one region didn't hold.

Visual: Split screen: a small, slow "LAB" server on the left, a big many-core "PRODUCTION" server on the right. A tick mark over the lab, a red X over production.

Narration:
Now here's the part I find fascinating. Microsoft does load testing. So why didn't testing catch this?

Because the bug gets worse on faster machines, with more cores and newer hardware. And the test lab used less powerful hardware than the real production servers. In testing, the bug simply never showed up.

We usually assume that if something works on a weaker machine, it will work on a stronger one. This bug broke that assumption. Your test environment is only as good as how closely it matches the real thing.

Visual: A crowd of tiny packets piled up behind a door. The door opens and they all rush through at once, knocking the server over again.

Narration:
There's one more twist. When engineers restarted servers, the restarted servers were instantly flattened by all the traffic that had piled up waiting for them. Engineers call this a thundering herd. Imagine a stadium gate that's been jammed for an hour. The moment it opens, everyone rushes it at once, and it jams again.

So recovery itself became part of the problem. That's a big reason a failure that spread in under two hours took roughly a day to fix.

And again: no hackers. Just an old bug, a busy day, and a lab that was too slow to see it coming.

## Chapter 5. Quick hits: Workday, Chase, Apple (8:00 to 10:00)

Mock headline and status-page cards with light motion.

Visual: Calendar again. Friday evening, Monday and Tuesday light up in turn.

Narration:
The other three failures are shorter stories, partly because the companies said much less about them.

Visual: Two databases side by side, labelled "PRODUCTION" and "DISASTER RECOVERY". A dotted line labelled "TEST" accidentally connects them. Data icons on the production side start scrambling.

Narration:
Workday, Friday evening. Workday runs payroll and HR for thousands of companies. On the evening of the 13th it went down and stayed down until the next morning.

On screen, as a mock status card: "Fri 13 Nov, about 5:15 PM ET: service offline". "Sat 14 Nov, about 11 AM ET: restored".

Narration:
The cause? During a test of its disaster-recovery systems, those backup systems unexpectedly connected to the live production databases, and the data ended up inconsistent.

Read that again. The system built to save you in a disaster caused the disaster. Testing your backups is exactly the right thing to do. But a test has to be truly isolated from the real thing, or it isn't really a test.

Visual: A banking app spinner, then the Chase statement as a pull quote.

Narration:
Chase, Monday. From around 10 in the morning to 6:30 in the evening Eastern, roughly nine hours, Chase customers couldn't reliably get into their accounts. People at Bank of America and Wells Fargo reported problems too. Chase's explanation, in full, was "a software bug in an on-premise hardware system". It also said the outage wasn't cyber-related.

On screen, pull quote: "a software bug in an on-premise hardware system". Attribution: "JPMorgan Chase statement, 16 Nov 2026".

Narration:
That's one sentence for a nine-hour outage at one of the biggest banks in the world. Which bug? Which system? We don't know.

Visual: A generic cloud sign-in screen failing, then Apple's statement as a pull quote.

Narration:
Apple, Tuesday. iCloud sign-in, the App Store and Apple Music were disrupted for several hours. Apple blamed an "internal update" and ruled out a cyberattack. It didn't say what was updated.

On screen, pull quote: "an internal update caused some outages". Attribution: "Apple statement, 17 Nov 2026".

Visual: A scorecard with five rows: Microsoft and FAA marked "detailed explanation", Workday "short notice", Chase and Apple "one sentence".

Narration:
So two of these five failures have real technical explanations. The other three are a sentence or two each. That gap matters. If companies won't explain failures, people fill the silence with conspiracy theories.

## Chapter 6. So was it connected? (10:00 to 11:30)

Visual: The conspiracy board from chapter 2 returns, but now each tile shows its real cause in one line.

Narration:
So, back to the big question. Was it all connected?

According to US officials, no. The Secretary of Homeland Security called them separate issues. The Director of National Intelligence said they were separate maintenance and technical changes, not a coordinated or state-sponsored attack. And the rogue AI theory? No evidence for it either. Microsoft said outright that its outage wasn't related to AI.

On screen, pull quote: "These are separate service outages associated with maintenance and technical changes. They are not a coordinated or state-sponsored attack." Attribution: "Director of National Intelligence, House hearing, 18 Nov 2026".

Visual: The five causes in a column: "July update", "new router", "backup test", "software bug", "internal update". Four of them glow the same color, labelled "A CHANGE".

Narration:
But look at the causes side by side and a different pattern jumps out. Microsoft: an update. The FAA: a new router being installed. Workday: a test. Apple: an update. In four of the five, the failure started with someone changing something.

That's not a conspiracy. That's how modern systems actually break. Big systems are changed constantly: updates, upgrades, migrations, tests, thousands every week. Most go fine. But every change is a small risk, and with that many happening at once, some weeks a few of them fail together. It feels like a pattern. It's really just volume.

Visual: A simple graph: number of changes going up over time, with failure spikes scattered randomly across it. Illustrative only: no axis numbers.

Narration:
This is why good engineering teams obsess over how they change things, not just what they build. They roll out to a small slice first. They keep test environments as close to real as possible. They schedule risky work for quiet hours. And they make sure a backup test can never touch the real system.

None of that is glamorous. But in this one week, missing pieces of it grounded flights, froze payroll and locked people out of their bank accounts.

So was it hackers? No. The root cause was something much more ordinary, and much harder to fix: change.

## Chapter 7. Outro and Poland tease (11:30 to 12:00)

Visual: Fade to a winter night. A map of Poland dotted with small wind-turbine and solar-panel icons.

Narration:
But not every failure is an accident.

In December 2025, someone broke into more than thirty wind and solar substations across Poland and damaged the equipment that lets the grid control them. It was a deliberate, destructive attack on a national power grid in the middle of winter. And yet the lights stayed on. How? That's the next video.

On screen: "29 December 2025. More than 30 wind and solar sites."

Visual: End screen: a placeholder card for the next video ("Next: the attack on Poland's grid") and a generic subscribe button. Leave the areas YouTube's end-screen elements cover free of text.

Narration:
If one of these outages hit you that week, tell me which one in the comments. And if you want to understand what really breaks when the world goes dark, subscribe. This is Root Cause.

---

# Short: How one router froze every departure in America (45 seconds, 9:16)

A separate vertical video. Reuse the connection-storm animation from chapter 3, laid out for a vertical frame.

Visual: A departures board flips to HOLD.

Narration:
November 13th: every departure in America is frozen. Not hackers. A router.

Visual: A pin drops on El Dorado, Arkansas. A new router appears.

Narration:
At a radio site in Arkansas, a contractor installed a new router for the FAA's air traffic network. It had a broadcasting feature switched on.

Visual: Packet waves flood older boxes, which flash red. Counter: "1,000 attempts / 4 to 5 sec".

Narration:
The result was about a thousand connection attempts every four to five seconds, hammering older equipment that couldn't keep up. Seventeen of the twenty-two big control centers saw instability, and the FAA stopped all takeoffs.

Visual: Scissors cut the sites off. The network turns green.

Narration:
The fix: cut the two sites off the network, then switch that feature off on more than 60 routers.

Visual: Text: "Full story: 5 outages, 0 hackers". An arrow pointing to where the related-video link sits.

Narration:
And it was one of five huge outages that week. The full story is linked below.

---

# Sources (for the description)

- FAA: Nationwide ground stop questions and answers. https://www.faa.gov/newsroom/nationwide-ground-stop-questions-and-answers
- BleepingComputer: Microsoft says months-old bug caused global Microsoft 365 outage. https://www.bleepingcomputer.com/news/microsoft/microsoft-says-months-old-bug-caused-global-microsoft-365-outage/
- NPR (via GPB): FAA head details causes behind November national ground stop. https://www.gpb.org/news/2026/12/01/faa-head-details-causes-behind-november-national-ground-stop
- AeroCorner: FAA ground stop, L3Harris blames router clash. https://aerocorner.com/news/l3harris-router-incompatibility-faa-ground-stop-cause/
- StatusStack: Workday outage, November 13, 2026. https://statusstack.com/blog/workday-outage-november-13-2026
- Al Jazeera: US bank outage, what caused Chase problems and Zelle payment delays? https://www.aljazeera.com/news/2026/11/17/us-bank-outage-what-caused-chase-problems-and-zelle-payment-delays
- IBTimes UK: Apple blames internal update after outage hits iCloud and Apple Pay, rules out cyberattack. https://www.ibtimes.co.uk/apple-blames-internal-update-after-outage-hits-icloud-apple-pay-rules-out-cyberattack-1833027
- ABC News: National intelligence director sees no signs of cyberattack amid tech outages. https://abcnews.com/US/national-intelligence-director-signs-cyberattack-amid-tech-outage/story?id=138229967
- Deseret News: "No indication of a cyberattack": how officials are answering a week of outages and rumors. https://www.deseret.com/politics/2026/11/18/cyberattack-rumors-government-responds/
- Fortune: Expert on the outages at Microsoft, the FAA, and Chase. https://fortune.com/2026/12/01/us-system-outages-microsoft-faa-chase-nsa-ai-patching
- CERT Polska: Energy sector incident report, 29 December 2025. https://cert.pl/en/posts/2026/01/incident-report-energy-sector-2025/

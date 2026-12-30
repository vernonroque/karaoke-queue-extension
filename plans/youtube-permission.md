# YouTube rules: selling Karaoke Queue and using it at events

Researched December 26, 2026. This is Claude's reading of YouTube's published rules, not legal advice.

## Short answers

| Question | Answer |
|---|---|
| Can I sell the extension? | Probably, for private home use at a flat price. YouTube could still object to how it works. |
| Can videos change automatically? | Unclear. A **Play next** button is lower risk, but not guaranteed to be allowed. |
| Can I use it for karaoke at a restaurant? | Probably not under YouTube's terms, even on youtube.com and with someone pressing play. |
| How do I get approval? | There is a form for song search. I found no clear process for automatic video changes. |

## To do, in order

- [ ] Write a privacy policy that links to Google's, and show the link clearly in the app.
- [ ] Write terms of use that link to YouTube's terms and say users agree to them. Also say "private, personal use only".
- [ ] Replace automatic video changes with a **Play next** button.
- [ ] Record a short demo of the whole app.
- [ ] Submit YouTube's form (details below) and keep every reply.
- [ ] Check the Chrome Web Store's rules. These haven't been reviewed yet.
- [ ] Have a lawyer review the app, the terms and YouTube's answer.
- [ ] Start selling only after the search increase is approved and the lawyer's review is done.

## What YouTube's rules say

Two sets of rules apply:

- **YouTube Terms of Service** (US version, effective December 15, 2023) cover the extension, because it controls a normal youtube.com tab.
- **API Developer Policies** cover song search. Their change log was last updated December 15, 2026.

### Where videos are shown

You may not:

> "use the Service to view or listen to Content other than for personal, non-commercial use (for example, you may not publicly screen videos or stream music from the Service)" (Terms, restriction 9)

"The Service" includes youtube.com, so playing videos on YouTube's own site doesn't avoid this rule.

### Automatic video changes

I found no rule that directly addresses an extension that changes the video. The closest ones ban:

> "access the Service using any automated means (such as robots, botnets or scrapers)", except with YouTube's written permission (Terms, restriction 3)

> "circumvent, disable, fraudulently engage with, or otherwise interfere with any part of the Service" (Terms, restriction 2)

The API policies also say not to "automate or trigger views" without the user's "prior specific and express consent" (III.I.2).

The extension currently opens the next song without a click, so YouTube *could* say these apply. This is true even at a private home party. With a **Play next** button, a person chooses to open each video.

### Charging

- **Allowed, subject to the other rules:** "Selling an API Client", meaning an app that uses YouTube's API (III.G.2.1).
- **Needs written approval:** selling "access to any components of YouTube API Services" (III.G.1.2). Don't make search a paid extra. Ask whether a flat price that includes search is OK.
- **Not allowed:** charging to watch videos in an embedded player (III.F.3.1), or features that "trade video views for a fee" (III.F.3.3). The app doesn't use an embedded player, but charging per song looks risky.
- **Not allowed:** selling ads where YouTube content is the main draw (Terms, restriction 10).

## Selling it safely

- Charge a flat price for the queue, QR code and fair turns.
- Say "private, personal use only" in the terms, on the store page and when a party starts.
- Don't market it to bars, restaurants, paid events or karaoke hosts.
- Reserve the right to cut off accounts, and do it if you learn a venue is using it.
- Consider a guest limit suited to house parties.

You can't fully stop venues from using it. I found no YouTube rule saying you must police every customer, but ask the lawyer how much these steps protect you.

**Search limit:** the app gets 100 new searches a day, shared by all customers. A few parties could use that up.

## Restaurant event

Pressing play by hand helps with the automation issue, but not the public screening one. Copyright is a separate question: playing music in public generally needs permission from the rights holders, and the rules depend on the country.

- **Higher risk:** open to the public, a cover charge, advertising, or karaoke used to attract customers.
- **Lower risk, but still unclear:** a closed private room with only friends and family, and no charge for karaoke.

Before the event:

- [ ] Ask the restaurant: "Do you have a music license, and does it cover karaoke?" In the US, these usually come from ASCAP, BMI, SESAC and GMR. A license doesn't override YouTube's terms, and may not cover karaoke videos or on-screen lyrics.
- [ ] Use a karaoke source that specifically allows public or commercial use, or hire a karaoke host whose music is licensed for public events.

The extension only works with YouTube today, so another source means running the singer list separately or adapting the app.

Promoting a restaurant event with the extension would also undercut a "home use only" message.

## Getting YouTube's approval

### Song search

Use the [Audit and Quota Extension Form](https://support.google.com/youtube/contact/yt_api_form). YouTube checks that the app follows its API rules before raising the search limit. Requests for written approval appear to use the same form.

Have ready:

- [ ] Legal name, address, website and contact details
- [ ] What the app does, who it's for and how you'll charge
- [ ] Google Cloud **project number**
- [ ] Links to the app and privacy policy, plus the terms
- [ ] Screenshots of the homepage, with the privacy link visible, and the privacy policy
- [ ] A test login, or a screen recording of the whole app
- [ ] How many searches you need per day, and why

I couldn't read the last part of the form, so it may ask for more. I found no fee or stated review time. If you're rejected, use the [appeal form](https://support.google.com/youtube/contact/yt_api_appeals).

Don't submit it until the privacy policy and terms are ready. YouTube says incomplete forms cause delays.

### Automatic video changes

The terms mention "prior written permission", but I found no form or email for requesting it. You can ask in the form above, though that team may only handle the API. Passing the review wouldn't automatically approve this feature, and no reply isn't permission.

Draft message, describing how the app works today:

> My Chrome extension runs a karaoke queue for private home parties. When a video finishes on youtube.com, including any closing ad, it opens the next video chosen by the guests in the same tab. It doesn't block ads, download videos or change the player. Do I have YouTube's written permission for this, and may I sell the extension for a flat price with YouTube search included? If this isn't the right team, who should I contact?

If the **Play next** button is built first, change this to ask about automatic changes as a future feature.

## Where the app stands today

- **Missing:** a link to YouTube's terms, and your own terms saying users agree to them (III.A.1).
- **Missing:** a privacy policy that links to Google's (III.A.2).
- **Already handled:** saved search results are deleted after 29 days. The limit is 30.
- **Already handled:** the extension waits for ads to finish.

The guest page is already online, so the missing items matter even before you charge.

## Questions for a lawyer

1. Does changing videos in a youtube.com tab count as "automated means" or "interference"? Does a **Play next** button change that?
2. Can I charge a flat price if customers only use it privately? Can that price include YouTube search?
3. Am I liable if a customer uses it in a bar, and what should my terms say?
4. Which features need YouTube's written approval?

## Sources

- [YouTube Terms of Service](https://www.youtube.com/t/terms?gl=US&hl=en)
- [API Services Terms of Service](https://developers.google.com/youtube/terms/api-services-terms-of-service)
- [API Developer Policies](https://developers.google.com/youtube/terms/developer-policies)
- [Policy change log](https://developers.google.com/youtube/terms/revision-history)
- [Quota and compliance audits](https://developers.google.com/youtube/v3/guides/quota_and_compliance_audits)
- [Search limits](https://developers.google.com/youtube/v3/determine_quota_cost)

Recheck these before submitting the form or selling, because the rules can change.

// Founders and owners: what they said in speeches, interviews and books.
import type { PersonIn } from "../legends";
import { m, q } from "./make";

export const FOUNDERS: PersonIn[] = [
  { id: "oprah", name: "Oprah Winfrey", field: "founders", who: "From rural Mississippi to a media company of her own", story: [
    m("ow-mississippi", "1950s", "Mississippi", "Born into poverty in rural Mississippi.", "Your start doesn't set your limit."),
    m("ow-baltimore", "1977", "Taken off the news", "Pulled from her evening news anchor job in Baltimore, she's moved to a morning talk show.", "A demotion can point you to your gift."),
    m("ow-own", "2011", "OWN", "Launches her own network. It struggles at first, and she says so publicly, then turns it around.", "Admit the stumble, then fix it."),
  ], quotes: [
    q("There is no such thing as failure. Failure is just life trying to move us in another direction.", "Harvard commencement speech", 2013, "comebacks", "A setback is a new direction."),
    q("What I learned at a very early age was that I was responsible for my life.", "O, The Oprah Magazine", 2007, "yourself", "Own your life early."),
    q("You are your possibilities. If you know that, you can do anything.", "O, The Oprah Magazine", 2007, "yourself", "See yourself as what you could be."),
    q("You are responsible for your life and when you get that, everything changes, my friends.", "The Oprah Winfrey Show finale", 2011, "yourself", "Taking charge changes everything."),
    q("I know where my lane is, and I know how to stay in my lane.", "Piers Morgan Tonight", 2011, "business", "Know what you're best at and stay there."),
    q("What I know for sure is you become what you believe.", "The Path Made Clear (book)", 2019, "yourself", "What you believe shapes who you become."),
  ] },
  { id: "steve-jobs", name: "Steve Jobs", field: "founders", who: "From a garage to Apple, and back", story: [
    m("sj-reed", "1972", "Dropping out", "Drops out of Reed College but keeps sitting in on classes, including calligraphy.", "Follow your curiosity."),
    m("sj-fired", "1985", "Fired", "Pushed out of Apple, the company he started.", "Getting fired can free you."),
    m("sj-return", "1997", "The return", "Comes back to Apple and turns it around.", "Love what you do and keep doing it."),
  ], quotes: [
    q("You can't connect the dots looking forward; you can only connect them looking backwards.", "Stanford commencement speech", 2005, "yourself", "Trust that today's steps will add up."),
    q("I'm convinced that the only thing that kept me going was that I loved what I did.", "Stanford commencement speech", 2005, "work", "Love for the work outlasts setbacks."),
    q("Getting fired from Apple was the best thing that could have ever happened to me.", "Stanford commencement speech", 2005, "comebacks", "A loss can free you to start over."),
    q("Stay hungry. Stay foolish.", "Stanford commencement speech", 2005, "work", "Never stop wanting more or trying new things."),
    q("You have to trust in something: your gut, destiny, life, karma, whatever.", "Stanford commencement speech", 2005, "yourself", "Believe in something bigger than the moment."),
  ] },
  { id: "sara-blakely", name: "Sara Blakely", field: "founders", who: "From selling fax machines to building Spanx", story: [
    m("sbl-fax", "1990s", "Fax machines", "Sells fax machines door to door for years after failing the LSAT twice.", "Rejection makes you tougher."),
    m("sbl-spanx", "2000", "Spanx", "Starts Spanx with $5,000 of her savings.", "Start small with your own money."),
    m("sbl-billion", "2012", "A billionaire", "Becomes the youngest self-made woman billionaire, owning all of her company.", "Keeping ownership keeps your choices."),
  ], quotes: [
    q("We'd sit around the dinner table and he'd ask, 'What did you guys fail at this week?'", "CNBC", 2019, "roots", "Make failing normal, starting at home."),
    q("Failure is just not trying.", "Interview", 2019, "comebacks", "The only real failure is not trying."),
  ] },
  { id: "jeff-bezos", name: "Jeff Bezos", field: "founders", who: "From a Wall Street job to Amazon", story: [
    m("jb-quit", "1994", "Quitting", "Leaves a good job in New York to sell books online, out of a garage in Seattle.", "Pick the choice you'd regret not making."),
    m("jb-amazon", "1997", "Going public", "Amazon goes public, still mostly a bookstore.", "Start narrow, then grow."),
  ], quotes: [
    q("Cleverness is a gift, kindness is a choice.", "Princeton commencement speech", 2010, "yourself", "What you choose says more than what you were given."),
    q("In the end, we are our choices. Build yourself a great story.", "Princeton commencement speech", 2010, "yourself", "Your choices write your story."),
    q("Will you wilt under criticism, or will you follow your convictions?", "Princeton commencement speech", 2010, "critics", "Decide now how you'll handle critics."),
  ] },
  { id: "phil-knight", name: "Phil Knight", field: "founders", who: "From the trunk of his car to Nike", story: [
    m("pk-trunk", "1964", "The trunk of his car", "With his old track coach, he starts Blue Ribbon Sports and sells running shoes out of his car.", "Start before you're ready."),
    m("pk-nike", "1971", "Nike", "Losing his supplier, he creates his own brand: Nike.", "When the deal falls apart, build your own."),
  ], quotes: [
    q("Giving up doesn't mean stopping. Don't ever stop.", "Shoe Dog (memoir)", 2016, "comebacks", "Drop the plan if you must, never the drive."),
    q("Belief, I decided. Belief is irresistible.", "Shoe Dog (memoir)", 2016, "business", "Sell what you truly believe in."),
    q("When you see only problems, you're not seeing clearly.", "Shoe Dog (memoir)", 2016, "business", "Look for the way through, not just the walls."),
  ] },
  { id: "robert-f-smith", name: "Robert F. Smith", field: "founders", who: "From Denver to Vista Equity, and paying it forward", story: [
    m("rfs-bell", "1979", "Bell Labs", "As a high school student he calls Bell Labs for months until they give him an internship.", "Persistence opens doors."),
    m("rfs-vista", "2000", "Vista Equity", "Founds Vista Equity Partners, a software investment firm.", "Build in the field you know."),
    m("rfs-morehouse", "2019", "Morehouse", "Pledges to pay off the student loans of Morehouse College's graduating class.", "Pick up others on the way."),
  ], quotes: [
    q("We're going to put a little fuel in your bus.", "Morehouse College commencement speech", 2019, "loyalty", "Help the next group go further."),
    q("You want to own it, you want to drive it, and you want to pick up as many people as you can along the way.", "Morehouse College commencement speech", 2019, "business", "Ownership is best when you share the ride."),
  ] },
];

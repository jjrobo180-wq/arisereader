// Actors: what they said as themselves (speeches, interviews, books, posts), never lines written for a role.
import type { PersonIn } from "../legends";
import { m, q } from "./make";

export const ACTORS: PersonIn[] = [
  { id: "denzel-washington", name: "Denzel Washington", field: "actors", who: "From Mount Vernon to two Oscars", story: [
    m("dw-mount-vernon", "1970s", "Mount Vernon", "Grows up in New York, where his mother runs a beauty shop. Mentors at the Boys Club keep him on track.", "Who you listen to matters."),
    m("dw-oscars", "2002", "Training Day", "Wins the Oscar for best actor, after winning for Glory in 1990.", "Keep doing the work between the wins."),
    m("dw-dillard", "2015", "Dillard University", "Tells graduates to put God first, fail big and aim to make a difference.", "Say plainly what you believe."),
  ], quotes: [
    q("Number one: Put. God. First.", "Dillard University commencement speech", 2015, "yourself", "Know what comes first for you, and say it."),
    q("Fail big. That's right. Fail big.", "Dillard University commencement speech", 2015, "comebacks", "Small, safe tries teach you less than big ones."),
    q("Don't just aspire to make a living. Aspire to make a difference.", "Dillard University commencement speech", 2015, "work", "Aim past the paycheck."),
    q("If I'm going to fall, I don't want to fall back on anything except my faith. I want to fall forward.", "University of Pennsylvania commencement speech", 2011, "comebacks", "When you fall, fall toward the goal."),
    q("Every failed experiment is one step closer to success.", "University of Pennsylvania commencement speech", 2011, "comebacks", "Count every miss as progress."),
    q("I've found that nothing in life is worthwhile unless you take risks.", "University of Pennsylvania commencement speech", 2011, "work", "The good stuff is on the other side of a risk."),
  ] },
  { id: "will-smith", name: "Will Smith", field: "actors", who: "From West Philadelphia to the biggest movie star in the world", story: [
    m("ws-grammy", "1989", "A Grammy, then broke", "Wins a Grammy as a rapper, then spends it all and owes back taxes.", "Success is easy to lose if you don't keep it."),
    m("ws-fresh", "1990", "The Fresh Prince", "Takes a sitcom role with no acting experience, and learns everyone's lines.", "When you're new, outwork the people who aren't."),
    m("ws-movies", "1990s", "Movie star", "Becomes one of the biggest box-office draws in the world.", "Work ethic beats talent that doesn't work."),
  ], quotes: [
    q("The only thing that I see that is distinctly different about me is I'm not afraid to die on a treadmill. I will not be out-worked, period.", "The Tavis Smiley Show", 2004, "work", "You can't control talent. You can control effort."),
    q("I've never viewed myself as particularly talented. I've viewed myself as slightly above average in talent.", "60 Minutes", 2007, "work", "You don't need to be the most gifted to be the best."),
    q("Where I excel is with ridiculous, sickening work ethic.", "60 Minutes", 2007, "work", "Pick the one thing you'll beat everyone at: effort."),
  ] },
  { id: "viola-davis", name: "Viola Davis", field: "actors", who: "From a poor childhood in Rhode Island to all four big awards", story: [
    m("vd-central-falls", "1970s", "Central Falls", "Grows up in deep poverty in Rhode Island, often without enough food or heat.", "Hard beginnings don't decide the ending."),
    m("vd-emmy", "2015", "The Emmy", "Becomes the first Black woman to win the Emmy for lead actress in a drama.", "Being first means opening the door for the next."),
    m("vd-egot", "2023", "EGOT", "With a Grammy for her memoir, she has an Emmy, Grammy, Oscar and Tony.", "Keep going after the first big win."),
  ], quotes: [
    q("The only thing that separates women of color from anyone else is opportunity.", "Emmy acceptance speech", 2015, "critics", "Talent is everywhere. Opportunity isn't. Make some for others."),
    q("You cannot win an Emmy for roles that are simply not there.", "Emmy acceptance speech", 2015, "business", "If the parts don't exist, someone has to create them."),
  ] },
  { id: "tyler-perry", name: "Tyler Perry", field: "actors", who: "From New Orleans to owning a studio bigger than many in Hollywood", story: [
    m("tp-plays", "1992", "The first play", "Puts his savings into his first play. Almost nobody comes. He keeps putting it on for years, at times sleeping in his car.", "The first try rarely works. The tenth might."),
    m("tp-madea", "2000s", "His own audience", "His plays and films find a huge audience that Hollywood had overlooked.", "Serve the people others ignore."),
    m("tp-studios", "2019", "Tyler Perry Studios", "Opens his studio in Atlanta on land that was once a Confederate army base.", "Build your own table."),
  ], quotes: [
    q("While you're fighting for a seat at the table, I'll be down in Atlanta building my own.", "BET Awards, Ultimate Icon speech", 2019, "business", "Stop waiting to be let in. Build your own room."),
    q("Rather than being an icon, I want to be an inspiration.", "BET Awards, Ultimate Icon speech", 2019, "yourself", "Fame is about you. Inspiration is about them."),
    q("Every dreamer in this room, there are people whose lives are tied to your dream. Own your stuff, own your business, own your way.", "BET Awards, Ultimate Icon speech", 2019, "business", "Your dream isn't just yours. Other people are counting on it."),
    q("There was a power in that, that I didn't really get, until I got older.", "BET Awards, Ultimate Icon speech, on making his mother laugh", 2019, "roots", "The gift you used to survive can become your career."),
  ] },
  { id: "dwayne-johnson", name: "Dwayne Johnson", field: "actors", who: "From $7 in his pocket to the highest-paid actor", story: [
    m("dj-miami", "1991", "University of Miami", "Plays defensive line on a national championship team and dreams of the NFL.", "Have a big goal, even if it changes."),
    m("dj-cut", "1995", "Seven bucks", "Cut by the Calgary Stampeders and sent home with $7.", "The lowest point can set your direction."),
    m("dj-seven-bucks", "2012", "Seven Bucks", "Names his production company Seven Bucks, to remember where he started.", "Remember where you came from."),
  ], quotes: [
    q("When you have nothing and you're scratching and clawing for everything you can get - all in the spirit of making your football dreams come true.", "Instagram, on the CFL", 2021, "roots", "Having nothing can make you hungrier than anyone."),
    q("You become the hardest worker in the room. You will not be denied.", "Instagram, on the CFL", 2021, "work", "When nothing is promised, work like it."),
    q("He has no idea what cutting me did for my psyche and drive.", "Twitter, on the coach who cut him", 2016, "comebacks", "The no that hurts can drive you for years."),
    q("Dreams shattered, sent home with seven bucks in my pocket.", "Interview with GOOD", 2016, "comebacks", "Remember the bottom so you never take the top for granted."),
  ] },
  { id: "kevin-hart", name: "Kevin Hart", field: "actors", who: "From a shoe store in Philadelphia to the highest-paid comedian", story: [
    m("kh-shoe", "1990s", "Amateur night", "Selling sneakers in Philadelphia, he tries amateur night and keeps going back.", "Try the thing you're curious about."),
    m("kh-flops", "2000s", "The flops", "A Saturday Night Live audition that doesn't land, a canceled sitcom and a film that flops.", "Rejection isn't the end of the road."),
    m("kh-hartbeat", "2010s", "Hartbeat", "Builds his own company and tours to become the world's top-earning comic.", "If one plan doesn't work, make another."),
  ], quotes: [
    q("Everybody wants to be famous, but nobody wants to do the work.", "Golf Channel interview", 2017, "work", "Want the work, not just the result."),
    q("My mindset is: It's okay to fail, but it's not okay to quit.", "I Can't Make This Up", 2017, "comebacks", "Failing is part of it. Quitting ends it."),
    q("If I put the work in, it has no choice but to come.", "The School of Greatness with Lewis Howes", 2017, "work", "Work is the one bet that always pays something."),
    q("Just because one roadmap didn't work, it doesn't mean you can't create another.", "Fortune", 2025, "comebacks", "When the plan fails, draw a new one."),
  ] },
  { id: "matthew-mcconaughey", name: "Matthew McConaughey", field: "actors", who: "From rom-coms to the Oscar", story: [
    m("mm-break", "2010", "Saying no", "Tired of the same roles, he turns down rom-coms and waits for different work.", "Saying no can be the biggest move."),
    m("mm-oscar", "2014", "The Oscar", "Wins best actor for Dallas Buyers Club.", "Reinvention takes patience."),
  ], quotes: [
    q("My hero's always 10 years away. I'm never gonna be my hero. I'm not gonna attain that.", "Oscar acceptance speech", 2014, "work", "Chase the person you could be in ten years."),
    q("That keeps me with somebody to keep on chasing.", "Oscar acceptance speech", 2014, "work", "A goal you never quite reach keeps you growing."),
  ] },
];

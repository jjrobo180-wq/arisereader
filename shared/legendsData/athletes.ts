// Athletes: what they said in interviews, speeches, books and essays.
import type { PersonIn } from "../legends";
import { m, q } from "./make";

export const ATHLETES: PersonIn[] = [
  { id: "michael-jordan", name: "Michael Jordan", field: "athletes", who: "From not making varsity to six championships", story: [
    m("mj-laney", "1978", "Not on varsity", "As a sophomore he's left off his high school's varsity team and plays junior varsity instead.", "Getting passed over can light the fire."),
    m("mj-titles", "1990s", "Six titles", "Wins six NBA championships with the Chicago Bulls.", "Keep the hunger after you win."),
  ], quotes: [
    q("I can accept failure. Everyone fails at something. But I can't accept not trying.", "I Can't Accept Not Trying (book)", 1994, "comebacks", "Missing is fine. Not shooting isn't."),
    q("I've failed over and over and over again in my life. And that is why I succeed.", "Nike \"Failure\" ad", 1997, "comebacks", "Every miss is part of the record that made him."),
  ] },
  { id: "kobe-bryant", name: "Kobe Bryant", field: "athletes", who: "Straight from high school to five championships", story: [
    m("kb-draft", "1996", "From high school", "Goes straight from high school to the NBA.", "Bet on your preparation."),
    m("kb-titles", "2000s", "Five titles", "Wins five championships with the Los Angeles Lakers.", "Practice when nobody's watching."),
    m("kb-oscar", "2018", "An Oscar", "Wins an Oscar for Dear Basketball, a short film he wrote.", "You can be great at more than one thing."),
  ], quotes: [
    q("To sum up what mamba mentality is, it means to be able to constantly try to be the best version of yourself.", "Mamba Mentality Tour", 2016, "work", "Compete with who you were yesterday."),
    q("I liked challenging people and making them uncomfortable. That's what leads to introspection and that's what leads to improvement.", "The Mamba Mentality (book)", 2018, "critics", "Discomfort is where you grow."),
  ] },
  { id: "serena-williams", name: "Serena Williams", field: "athletes", who: "From public courts in Compton to 23 Grand Slams", story: [
    m("sw-compton", "1980s", "Compton", "Learns tennis on public courts with her father and sister.", "You don't need perfect conditions to start."),
    m("sw-slams", "1999–2017", "23 Grand Slams", "Wins 23 Grand Slam singles titles, the last while pregnant.", "Raise the standard, then raise it again."),
    m("sw-ventures", "2022", "Serena Ventures", "Steps away from tennis to grow her investment firm and her family.", "Choose what matters most, out loud."),
  ], quotes: [
    q("I have never liked the word retirement. It doesn't feel like a modern word to me.", "Vogue", 2022, "yourself", "Name your own next chapter."),
    q("I'm here to tell you that I'm evolving away from tennis, toward other things that are important to me.", "Vogue", 2022, "yourself", "Moving on can be growing, not quitting."),
    q("If I have to choose between building my tennis résumé and building my family, I choose the latter.", "Vogue", 2022, "loyalty", "Be clear about what you'd pick."),
  ] },
  { id: "lebron-james", name: "LeBron James", field: "athletes", who: "A kid from Akron who kept his promise", story: [
    m("lj-akron", "1980s", "Akron", "Raised by his mother, moving often, until a youth coach's family takes him in.", "The people who help you early matter most."),
    m("lj-decision", "2010", "Leaving", "Leaves Cleveland for Miami and wins two titles there.", "Growth sometimes means leaving."),
    m("lj-home", "2014", "Coming home", "Returns to Cleveland and, in 2016, wins the city's first title in 52 years.", "Go back for the people who raised you."),
  ], quotes: [
    q("In Northeast Ohio, nothing is given. Everything is earned. You work for what you have.", "Sports Illustrated", 2014, "work", "Where you're from can teach you how to work."),
    q("Before anyone ever cared where I would play basketball, I was a kid from Northeast Ohio.", "Sports Illustrated", 2014, "roots", "Remember who you were before the spotlight."),
    q("My relationship with Northeast Ohio is bigger than basketball. I didn't realize that four years ago. I do now.", "Sports Illustrated", 2014, "roots", "Some things only make sense after you leave."),
    q("I'm not promising a championship. I know how hard that is to deliver.", "Sports Illustrated", 2014, "work", "Promise effort, not results."),
  ] },
  { id: "kevin-durant", name: "Kevin Durant", field: "athletes", who: "Raised by a single mom to MVP", story: [
    m("kd-pg", "1990s", "Prince George's County", "His mother raises two boys alone in Maryland, often going without so they can eat.", "Know who sacrificed for you."),
    m("kd-mvp", "2014", "MVP", "Wins the MVP award and gives it to his mom in his speech.", "Give credit where it's owed."),
  ], quotes: [
    q("You made us believe. You kept us off the street. You're the real MVP.", "NBA MVP speech", 2014, "loyalty", "Thank the people who carried you."),
    q("Everything in my life I had to go take it. Nothing was ever given to me.", "NBA MVP speech", 2014, "work", "If it isn't handed to you, go get it."),
    q("I failed so many times and got back up. I went through the toughest times but I'm still standing.", "NBA MVP speech", 2014, "comebacks", "Still standing is a win."),
  ] },
  { id: "simone-biles", name: "Simone Biles", field: "athletes", who: "From foster care to the most decorated gymnast", story: [
    m("sb-foster", "1990s", "Foster care", "Spends time in foster care before her grandparents adopt her.", "Family is who shows up."),
    m("sb-tokyo", "2021", "Tokyo", "Withdraws from events at the Olympics to protect her mental health.", "Stepping back can be the strongest move."),
    m("sb-paris", "2024", "Paris", "Comes back and wins three gold medals.", "You can come back on your own terms."),
  ], quotes: [
    q("We're not just athletes, we're people.", "Tokyo Olympics press conference", 2021, "yourself", "You're a person first."),
    q("At the end of the day we're not just entertainment, we're humans.", "Tokyo Olympics press conference", 2021, "critics", "Your health counts more than the show."),
    q("I just don't quit. That's not what I do.", "Interview", 2021, "comebacks", "Stepping back isn't quitting."),
  ] },
];

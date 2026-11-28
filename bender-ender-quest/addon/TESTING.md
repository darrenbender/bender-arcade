# Testing checklist: Challenge 1, The Warden Arena

Try this in a **test world** before the real one. Make it a **creative** world with
**Bender Ender Quest** and **Bender Power Suits** both active. For the battle part, a second
player (or a second device) helps.

Tick each box as you go. If something's wrong, note what you did and what you saw.

## Getting started

- [ ] When you join, chat says **Bender Ender Quest v1.0.0 is on** and **Eyes of Ender: 0 / 12**.
- [ ] You get a **Challenge Book** and the **Challenge Kit**: Arena Center, 2 Tower Bases, a
      Warden Gate, a chest and ladders.
- [ ] The three marker blocks are in the creative inventory (Construction tab).
- [ ] Tap the Challenge Book: a list of 7 goals with circles, **Goals: 0 / 7** or so, and
      **Start the Battle** greyed out with a padlock.
- [ ] Type `/bender:checklist`: the same list opens.

## Building (creative)

- [ ] Place the **Arena Center** on open ground: a title says **Arena Center: Placed!**
- [ ] Place a second Arena Center: it disappears and says **Already placed!**
- [ ] Build a ring of walls, **25 blocks across**, 6 tall. The book says
      *Size 25 × 25 (need 30 × 30)*.
- [ ] Make it **31 across**. A few seconds later: **Arena floor and walls: done!** with a
      sound and sparkles. (Leave a 3-wide, 4-tall gap in one wall for now.)
- [ ] With the gap and no Warden Gate yet, the arena says **Hole in the wall (… side)**
      and the side is right.
- [ ] Put the **Warden Gate** on the ground in the gap: **Warden Gate: done!**
- [ ] Make the gap 2 wide: the gate unticks (*Opening 2 wide*). Widen it again.
- [ ] Place both **Tower Bases** about 14 apart inside the arena. Build Tower 1 to 9 blocks:
      the book says *Tower 1: 9 / 15 tall*.
- [ ] Build both towers to 15 with **ladders** up the side: each one ticks.
- [ ] Try the towers **8 apart**: *Grapple gap* says *8 blocks apart (need 12 to 24)*. Move
      one back.
- [ ] Put a **chest** on top of a tower: **Reward chest: done!**
- [ ] Put a glass roof over half the arena: **Open sky** unticks. Take it off.
- [ ] Everything done: a big **ARENA COMPLETE!** title and **Invite Dad to join for the battle!**
- [ ] Break 3 ladders: a chat message says **Tower 1 isn't done any more**. Put them back.
- [ ] A third Tower Base disappears (**Already placed!**).
- [ ] Building and breaking near the arena doesn't make the game stutter.

## The battle (survival)

- [ ] A second player joins. Both get the welcome kit.
- [ ] Book → **Start the Battle!** → **FIGHT!** (or tap the Warden Gate block).
- [ ] Both players switch to **survival** and land **on top of the two towers**.
- [ ] Both get a **bow, 64 arrows, 16 steak and the Grapple Hook**.
- [ ] **3… 2… 1… FIGHT!** shows on both screens.
- [ ] The **Warden** comes out of the ground **at the gate**. No other mobs appear.
- [ ] The Warden's health bar shows **250 / 250** above the hotbar and goes down as you
      hit it.
- [ ] The **Grapple Hook** zips you from one tower to the other (aim at the other tower's
      top).
- [ ] A zombie or creeper that walks into the arena vanishes in a puff.
- [ ] One player dies: they **keep their things**, respawn **outside the arena**, and the
      other player is told to keep going.
- [ ] Book → **Jump back in!** puts them on top of a tower.
- [ ] **Both** players die at once: **The Warden won…**, the Warden disappears, and after
      respawning everyone is back to their old game mode.
- [ ] Start again and **beat the Warden**: **VICTORY!**, fireworks, then **Eye of Ender!**
- [ ] The **reward chest** on the tower has **1 Eye of Ender**.
- [ ] The builder is back in **creative**, the other player back in their old mode.
- [ ] The book says **Eyes of Ender: 1 / 12**.
- [ ] Win again: **Great fight!**, but no second Eye.

## Odd cases

- [ ] Without **Bender Power Suits** switched on, the battle still starts and chat says to
      switch it on for the grappling hook.
- [ ] Close the game during a battle and open it again: chat says the battle stopped, Keep
      Inventory is back to off, and everyone's game mode is back.
- [ ] If the Warden digs back into the ground, it comes back through the gate about
      5 seconds later.
- [ ] **Stop the battle** in the book ends it and gives everyone their game mode back.

## Settings to try

In `scripts/config.js`, change `wardenHealth` to `125` (easier) or `500` (vanilla), rebuild
the `.mcaddon` and import it again (see README). The health bar in the battle should match.

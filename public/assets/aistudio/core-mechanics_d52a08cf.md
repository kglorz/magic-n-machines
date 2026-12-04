# Epoch: Core Gameplay Mechanics & AI Architecture

## 1. Campaign & Match Hierarchy (`Epoch` -> `Year 1-5`)
**Epoch** uses a two-tier temporal progression structure that mirrors a machine learning training pipeline:

1. **Macro-Stage: Epochs (`Epoch 1`, `Epoch 2`, `Epoch 3`, ...)**
   * Each **Epoch** represents a full campaign stage consisting of a **Best-of-5 match** (first to **3 Year wins**).
   * Defeating the AI in **Epoch 1** commits all battle logs from that match into the AI's **Persistent Training History** and advances the player to **Epoch 2** (and so on across escalating Epochs).
2. **Micro-Stage: Years (`Year 1` to `Year 5`)**
   * Inside every Epoch, both the player and the AI start fresh at **6 Army Space** and **0 Valor** in **Year 1**, scaling symmetrically across up to 5 Years:

| Year | Army Space Cap | Cumulative Valor (Win / Loss) | Year Dynamics |
| :--- | :---: | :---: | :--- |
| **Year 1** | **6 Space** | **0 Valor** | Opening skirmish; all units are Tier 1 (Novice / Gen 1). |
| **Year 2** | **8 Space** | **2 / 3 Valor** | First Tier 2 (Veteran / Gen 2) upgrade unlocked; AI deploys its first intra-Epoch GA counter-squad. |
| **Year 3** | **9 Space** | **4 / 6 Valor** | Potential match point; first Tier 3 (Master / Gen 3) carry becomes affordable. |
| **Year 4** | **11 Space** | **6 / 9 Valor** | Large mixed-tier armies; mid-Epoch team overhauls become crucial. |
| **Year 5** | **12 Space** | **8 / 12 Valor** | Sudden-death 2-2 tiebreaker (**Singularity Overclock**: both teams gain **+1 Energy Pip every 2 seconds** automatically). |

---

## 2. Opening Baseline Squads (`Epoch 1, Year 1`)
In **Epoch 1, Year 1**, the AI has zero prior battle data on the player. Both sides begin with a mirrored, balanced **6 Army Space / 0 Valor** holy-trinity core (`1 Tank + 1 Line DPS + 1 AoE Control`) and neutral `0.5` PSO tactical weights:

| Faction | Frontline Tank (3 Space) | Backline Line DPS (1 Space) | Mid/Backline Control (2 Space) | Starting Budget |
| :--- | :--- | :--- | :--- | :--- |
| **Player (Medieval)** | **1x Knight** *(Novice)* | **1x Archer** *(Novice)* | **1x Mage** *(Novice)* | **6 Space / 0 Valor** |
| **AI (Robots)** | **1x Aegis** *(Gen 1)* | **1x Bolt** *(Gen 1)* | **1x Tesla** *(Gen 1)* | **6 Space / 0 Valor** |

*(In **Epoch 2, Year 1** and beyond, the AI replaces this fixed mirror template with a **GA- and PSO-compiled 6-Space counter-squad** trained on previous Epochs' logs.)*

---

## 3. Dual-Resource Economy & Full Overhaul Rules
Both the player and the AI follow the exact same deterministic resource rules with zero shop RNG or hidden stat advantages:

* **Army Space (Supply Cap):** Limits the total units deployed on the board (`6 -> 8 -> 9 -> 11 -> 12`). Multiple copies of the same class are permitted within the cap.
* **Valor Points (Per-Unit Upgrade Pool):** Earned strictly from Year outcomes (**+2 Valor** per Win, **+3 Valor** per Loss as a comeback mechanic; unit kills do not grant Valor). Valor is invested **individually per unit** on the hex grid:
  * **Tier 1 (Novice / Gen 1):** **0 Valor** *(Base stats & base kit)*
  * **Tier 2 (Veteran / Gen 2):** **2 Valor** *(+6 HP, +1 ATK, plus **Upgraded Passive**)*
  * **Tier 3 (Master / Gen 3):** **5 Valor total** *(+12 HP, +2 ATK, +1 DEF over Tier 1, plus **Upgraded Super**)*
* **Free Board Overhauls & 100% Valor Refund:** Between Years, either side can freely recall any unit from the board back to their hand/bench. Recalling an upgraded unit immediately refunds **100% of its invested Valor**, enabling complete mid-Epoch team pivots without penalty.

---

## 4. Battlefield Geometry: The 6x5 Hexagonal Grid
Combat plays out on a **6-row x 5-column pointy-top hexagonal grid** (30 total hexes; 15 hexes in the player's deployment zone, 15 hexes in the AI's deployment zone), indexed using **axial `(q, r)` coordinates**.

* **Directional Orientation (6 Neighbors per Hex):** Every unit has **3 front hexes** (facing the enemy side) and **3 rear hexes** (facing their own side), governing directional shield mitigation and rear-hex backstabbing.
* **Geometric Skill Shapes:**
  * **Single-Ring AoE (6 Hexes):** Hits all 6 immediate neighbors around a unit.
  * **Flower Cluster AoE (7 Hexes):** Hits a target center hex plus all 6 surrounding neighbors.
  * **3-Line Infinite Cone:** Traces three straight hex rays (one directly forward and two along the front-left and front-right hex diagonals) until exiting the board.

---

## 5. Symmetrical 5-Class Rosters & Unified Combat Rules
Both factions share identical base stats, Army Space costs, and kit mechanics.

### Base Stats Table (Tier 1: Novice / Gen 1)

| Role | Medieval Hero | AI Robot | Space | HP | ATK | DEF | ATK Speed | Range | Crit Rate | Energy Cost |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Main Tank** | **Knight** | **Aegis** | **3** | 28 | 4 | 4 | 0.8/s | 1 | 5% | 4 pips |
| **Bruiser** | **Barbarian** | **Crusher** | **2** | 22 | 6 | 2 | 1.0/s | 1 | 15% | 4 pips |
| **Burst Diver** | **Assassin** | **Glitch** | **1** | 12 | 7 | 1 | 1.5/s | 1 | 35% | 3 pips |
| **Line DPS** | **Archer** | **Bolt** | **1** | 13 | 6 | 1 | 1.4/s | 4 | 25% | 4 pips |
| **AoE Control** | **Mage** | **Tesla** | **2** | 14 | 5 | 1 | 0.9/s | 3 | 10% | 5 pips |

### Combat Resolution Rules
* **Unified Damage & Flat DEF:** All physical and spell attacks share one damage type. Flat **DEF** subtracts directly from incoming damage with a guaranteed floor of **1 damage**:
  $$\text{Damage} = \max(1,\ \text{ATK} - \text{DEF})$$
* **Critical Hits:** Deal **1.5x damage** (rounded up).
* **Energy Pip Generation:** Units gain **+1 Energy Pip** per basic attack and **+1 Energy Pip** on scoring a takedown (in-Year momentum bonus). Tanks and Bruisers (**Knight / Aegis**, **Barbarian / Crusher**) also gain **+1 Energy Pip** every time they lose **4 HP**. At max Energy Pips, a unit casts its Super on its next action tick.

### Class Kits & Tier Upgrades

1. **Knight / Aegis (Main Tank - 3 Space)**
   * **Passive (*Phalanx Ward* / *Hardlight Plating*):** Reduces incoming damage from the **3 front hexes** by **1** (minimum 1). *(Tier 2 / Gen 2:* Adjacent allies in the **2 rear hexes** take **1 less damage** from ranged attacks.)
   * **Super (*Aegis Slam* / *Gravity Well* - 4 Pips):** Gains a **9 HP Shield** for 4 seconds and taunts all enemies in the **6 adjacent hexes** for 2.5 seconds. *(Tier 3 / Gen 3:* Reflects **1 damage** back to attackers each time the shield is hit.)

2. **Barbarian / Crusher (Bruiser - 2 Space)**
   * **Passive (*Frenzy* / *Redline*):** Gains **+2 ATK** when below **50% HP** and heals **2 HP** on every 3rd basic attack. *(Tier 2 / Gen 2:* Basic attacks cleave the **2 hexes adjacent** to the primary target for **3 damage**.)
   * **Super (*Seismic Cleave* / *Gyro Slam* - 4 Pips):** Deals **9 raw damage** to all **6 surrounding hexes**. *(Tier 3 / Gen 3:* Knocks hit enemies back **1 hex** radially, stunning them for **1 second** on collision with a board edge or another unit.)

3. **Assassin / Glitch (Burst Diver - 1 Space)**
   * **Passive (*Backstabber* / *Backdoor*):** Gains **+40% Crit Chance** (75% total) when attacking an enemy from any of their **3 rear hexes**. *(Tier 2 / Gen 2:* Rear-hex attacks have **100% Crit Chance** and ignore **1 DEF**.)
   * **Super (*Shadow Slash* / *Zero-Day* - 3 Pips):** Teleports to an empty hex adjacent to the lowest-HP enemy within a **3-hex radius** and strikes for **guaranteed critical damage** (**11 raw damage** at Tier 1). *(Tier 3 / Gen 3:* Teleport radius increases to **4 hexes**, and killing the target refunds **2 Energy Pips**.)

4. **Archer / Bolt (Line DPS - 1 Space)**
   * **Passive (*Rapid Rhythm* / *Overclock*):** Every **4th basic attack** increases Attack Speed by **+15%** for the rest of the Year (stacking up to 3x). *(Tier 2 / Gen 2:* Triggers every **3rd attack** and stacks up to 4x.)
   * **Super (*Tri-Piercing Volley* / *Prism Beam* - 4 Pips):** Fires three infinite-range piercing bolts (straight ahead and along the front-left and front-right hex diagonals) dealing **8 raw damage** to every enemy hit. *(Tier 3 / Gen 3:* Bolts ignore **1 DEF** and slow hit enemies' Attack Speed by **25%** for 3 seconds.)

5. **Mage / Tesla (AoE Control - 2 Space)**
   * **Passive (*Arcane Splash* / *Chain Surge*):** Basic attacks deal **50% splash damage** (rounded up; **3 raw damage** at Tier 1) to the **6 hexes adjacent** to the primary target. *(Tier 2 / Gen 2:* Splash increases to **75% of ATK** and grants **+1 bonus Energy Pip** if splash hits 2 or more enemies.)
   * **Super (*Chrono Nova* / *System Freeze* - 5 Pips):** Blasts a **7-hex flower cluster** for **8 raw damage** and **freezes** all hit units in place for **1.75 seconds**. *(Tier 3 / Gen 3:* Shattering the freeze deals **+3 bonus damage** to each frozen target.)

---

## 6. AI Optimization Pipeline: Intra-Epoch & Cross-Epoch Learning

### A. Genetic Algorithm (GA): Composition, Generations, and Hex Placement
* **Chromosome Encoding:** $C = \big[ (u_1, g_1, q_1, r_1),\ \dots,\ (u_k, g_k, q_k, r_k) \big]$, representing robot classes, individual Gen 1-3 upgrades, and unique axial hex coordinates within the AI's 15-hex zone.
* **Budget Repair Operator:** Automatically downgrades unit generations if total Valor exceeds the Year cap, trims excess units if Army Space exceeds the cap, and resolves duplicate hex coordinates.
* **Fitness Evaluation:** Candidates battle a sliding window of player formations in fast headless simulations, scored by weighted win rate plus surviving HP percentage and battle speed.
* **Genetic Operators:** Top-2 elitism, 3-way tournament selection, single-point squad crossover, and three domain mutations (**Hex Shift**, **Valor/Generation Swap**, and **Equal-Space Class Substitution**).

### B. Dual-PSO: Symmetrical Combat Behavior Tuning
* Once both rosters and hex placements are locked in for the upcoming Year, **Particle Swarm Optimization (PSO)** runs independently for **both** the player and the AI (`12 particles x 8-10 iterations` against the opposing locked-in formation).
* Each particle tunes continuous tactical weights $\vec{x} \in [0, 1]^d$ per deployed class:
  * **$w_{\text{nearest}}$:** Priority for closest enemy in hex distance.
  * **$w_{\text{lowestHP}}$:** Priority for finishing off wounded enemies.
  * **$w_{\text{threat}}$:** Priority for sniping/diving high-ATK or high-tier carries.
  * **$d_{\text{kite}}$:** Spacing vs. aggression (kiting backward to preserve max hex range vs. holding ground for continuous DPS).
  * **$p_{\text{super}}$:** Energy Pip Super hold threshold (casting immediately vs. waiting for multi-unit line/flower alignments).

### C. Cross-Epoch Progression (`Epoch 1` -> `Epoch 2+`)
* **Within an Epoch (`Years 2-5`):** The GA and Dual-PSO adapt Year-by-Year using the current Epoch's battle log (weighted **0.70** toward current-Epoch Years and **0.30** toward prior-Epoch memory).
* **Between Epochs (`Epoch 2, Year 1` and onward):** Instead of reverting to the fixed `1 Aegis + 1 Bolt + 1 Tesla` mirror squad, the AI **warm-starts** **Year 1** of the new Epoch by running the GA (constrained to **6 Army Space, 0 Valor**) against the player's **previous Epoch logs** and initializing PSO with the previous Epoch's winning $g_{\text{best}}$ behavioral vector, opening every new Epoch with a tailored counter-formation and pre-tuned combat AI.
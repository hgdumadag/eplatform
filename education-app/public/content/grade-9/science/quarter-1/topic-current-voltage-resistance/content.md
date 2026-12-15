# Current, Voltage, and Resistance

> [!GOAL] What you’ll be able to do
>
> - Explain why an electric current needs a complete conducting path and a voltage difference.
> - Predict what happens to current when you change voltage or resistance, one at a time.
> - Use Ohm’s law to find any one of the three quantities, and explain why the answer makes sense.

Plan for two study blocks of about 30–35 minutes each. No equipment is required.

## 1. How a circuit works

### Start with a puzzle

A bird rests with both feet on one power line. A flashlight stops working when you open its switch. Both examples involve electric circuits. What would make a current flow in each case? Write down a guess and return to it at the end.

![A bird touches one wire with both feet. The two points are close together, so the voltage difference across its body is usually very small.](./images/bird-on-one-wire.svg)

### Follow the loop

A battery keeps a **voltage difference** between its terminals. Conducting wires make a path, and a **load** such as a bulb or resistor transfers electrical energy to other forms. Closing a switch completes the path. Opening it breaks the path, so **sustained current stops** in this simple circuit even though the battery still has a voltage across its terminals.

![Two schematic circuits. With a gap at the switch, sustained current is zero. With the switch closed and the battery providing a voltage, current follows the complete loop.](./images/open-and-closed-circuit.svg)

| Idea | What it measures | Water analogy | Unit |
| --- | --- | --- | --- |
| **Voltage** ($V$) | Energy transferred per unit charge between two points | Pressure difference between two points | volt (V) |
| **Current** ($I$) | Rate at which charge passes a point | Flow rate through a pipe | ampere (A) |
| **Resistance** ($R$) | How strongly a component opposes current | A restriction in the pipe | ohm (Ω) |

![A water analogy: pressure difference represents voltage, the amount passing a point in the same time represents current, and a narrower path represents more resistance at the same pressure difference.](./images/voltage-current-resistance-analogy.svg)

In a metal wire, charge carriers are already present. A battery transfers energy to the circuit; it doesn’t fill an empty wire with charge. Opening a pipe can spill water; opening a wire stops the sustained current in a simple loop. That’s where the analogy breaks down.

> [!EXAMPLE] Current doesn’t get used up
>
> In a steady, one-loop circuit, the same current flows just before and just after the bulb. The bulb transfers **energy** into light and heat. An **ammeter** goes in series, so current passes through it. A **voltmeter** reads a difference across two points and is connected across the component.

![Meter diagram: the ammeter is in the main loop in series. The voltmeter attaches to the two sides of the resistor to measure its voltage difference.](./images/ammeter-voltmeter-placement.svg)

### Predict, test, explain

Use the virtual circuit below. Before each change, write down whether current will increase, decrease, stay the same, or stop. Change only one thing at a time. Use the current readout to check. Don’t substitute real power lines, wall power, or equipment for the virtual circuit.

| Step | Set the virtual circuit | What to write down |
| --- | --- | --- |
| A | Switch closed, 3 V, 100 Ω | Record the starting current in mA. |
| B | Keep 100 Ω; increase the source to 6 V | Compare the result with A. What happens when voltage doubles? |
| C | Keep 6 V; increase resistance to 200 Ω | Compare with B. Which quantity stayed the same? |
| D | Keep B or C’s settings; open the switch | Compare source voltage and loop current. Did both go to zero? |

```interactive
{"spec":"interactives/ohms-law-lab.json","mode":"auto","height":690,"title":"Virtual Ohm’s Law Lab"}
```

<details><summary>Check your virtual lab observations</summary>

A gives **30 mA**. B gives **60 mA**: doubling voltage doubles current at the same resistance. C gives **30 mA**: doubling resistance halves current at the same voltage. In D the current is **0 mA**, but the source can still show **6 V**. The open switch interrupts the path.

</details>

## 2. Use Ohm’s law

### Turn the observations into a rule

For an **ohmic** component under unchanged conditions such as temperature, $V=IR$: the voltage **across the component** equals the current **through it** times its resistance. The virtual lab treats its source and resistor as ideal. A filament bulb can heat up and change resistance; an LED also does not follow a single constant-resistance rule across all settings.

![Two graphs. At fixed 100 ohms, current rises linearly as voltage increases. At fixed 6 volts, current falls along a curve as resistance increases. Each graph marks the two values that show doubling and halving.](./images/ohms-law-relationships.svg)

| Find | Rule | Before you calculate |
| --- | --- | --- |
| Voltage | $V=IR$ | Use current in A and resistance in Ω. |
| Current | $I=\frac{V}{R}$ | Use voltage in V and resistance in Ω. The result is in A. |
| Resistance | $R=\frac{V}{I}$ | Use voltage in V and current in A. The result is in Ω. |

**Unit check:** $1\text{ A}=1{,}000\text{ mA}$. Convert mA to A by dividing by 1,000. Convert A to mA by multiplying by 1,000.

### Work through one of each

1. **Find voltage.** A 150 Ω resistor carries 40 mA. Convert first: 40 mA = 0.040 A. Then $V=0.040\times150=6\text{ V}$. The answer is a voltage **across** the resistor.
2. **Find current.** An ideal 9 V source is across a 450 Ω resistor. $I=9/450=0.020\text{ A}=20\text{ mA}$. As a check, doubling the resistance to 900 Ω at 9 V would halve that current.
3. **Find resistance.** A resistor has 4.5 V across it and carries 30 mA. Use 0.030 A: $R=4.5/0.030=150\text{ Ω}$. Working backward, $0.030\times150=4.5\text{ V}$.

> [!CHECK] Now try without looking
>
> 1. An ohmic resistor carries 25 mA at 5 V. What is its resistance?
> 2. With the same resistor, increase the voltage from 5 V to 10 V. Predict the new current before calculating.
> 3. A learner says, “The voltage moves through a bulb and the current gets smaller on the way out.” Correct both parts.

<details><summary>Check your reasoning</summary>

1. $25\text{ mA}=0.025\text{ A}$, so $R=5/0.025=200\text{ Ω}$.
2. Current doubles to **50 mA** because resistance stays fixed at 200 Ω.
3. **Charge** flows; voltage is measured **between two points**. In a steady series loop, current does not drop after the bulb. Energy is transferred.

</details>

### Return to the bird

The bird’s feet are close together on the same wire, so the voltage difference **across its body** is usually very small. Touching a point at a different voltage could allow a dangerous current to flow. This is a thought experiment, never something to test. In a flashlight, by contrast, the battery deliberately supplies a voltage difference to drive current through the closed circuit.

> [!PRACTICE] Ready to check what you learned?
>
> Before you take the practice quiz, explain these three ideas in your own words: **voltage difference**, **rate of charge flow**, and **opposition to current**. After the practice explanations, take the assessment to apply the same ideas in different situations.

[Read more about Ohm’s law in OpenStax Physics](https://openstax.org/books/physics/pages/19-1-ohms-law).

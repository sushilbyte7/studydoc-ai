import type { DocPage } from "./types";

/**
 * Built-in sample study notes so the demo works with one click.
 * Written for StudyDoc AI: photosynthesis + magnetic effect of
 * electric current, English with Hindi terms mixed in.
 */
export const SAMPLE_NAME = "Sample Notes — Photosynthesis & Magnetism";

export const SAMPLE_PAGES: DocPage[] = [
  {
    page: 1,
    text: `Chapter Notes: How Plants Make Food

Photosynthesis is the process by which green plants prepare their own food using sunlight, water and carbon dioxide. In Hindi, photosynthesis is called प्रकाश संश्लेषण (prakash sanshleshan). The word itself explains the idea: photo means light and synthesis means to build or combine.

Chlorophyll is the green pigment present in leaves that absorbs sunlight and gives leaves their green colour. Chlorophyll is found inside tiny structures called chloroplasts. A chloroplast is an organelle inside plant cells where photosynthesis actually takes place.

Stomata are tiny pores present on the surface of leaves through which gases enter and leave the leaf. Carbon dioxide enters the leaf through stomata, while oxygen produced during photosynthesis is released through the same pores. Guard cells are the cells that surround each stoma and control its opening and closing.

The raw materials for photosynthesis are carbon dioxide from the air, water absorbed by the roots from the soil, and sunlight. The products are glucose, which is the food of the plant, and oxygen, which is released into the atmosphere. The overall equation is: carbon dioxide + water, in the presence of sunlight and chlorophyll, gives glucose + oxygen.`,
  },
  {
    page: 2,
    text: `Conditions and Importance of Photosynthesis

Sunlight is essential for photosynthesis because it provides the energy needed to build glucose from simple raw materials. This is why a plant kept in complete darkness cannot prepare food and eventually becomes weak and pale.

A famous experiment uses a destarched leaf to prove that sunlight is necessary for photosynthesis. In this experiment, part of the leaf is covered with black paper and the plant is kept in sunlight. The iodine test is a test used to detect the presence of starch in a leaf, where the leaf turns blue-black if starch is present. Only the uncovered part of the leaf turns blue-black, showing that starch is formed only where sunlight falls.

Photosynthesis is important for all life on Earth because it is the primary source of food for almost every living organism. It is also the main process that maintains the balance of oxygen and carbon dioxide in the atmosphere. Forests are often called the lungs of the Earth because they release large amounts of oxygen through photosynthesis.

Factors affecting photosynthesis include the intensity of sunlight, the concentration of carbon dioxide, the availability of water, and temperature. If any one factor is in short supply, the rate of photosynthesis decreases even if the other factors are plentiful.`,
  },
  {
    page: 3,
    text: `Magnetic Effect of Electric Current

The magnetic effect of electric current is the phenomenon in which a current-carrying conductor produces a magnetic field around it. In Hindi, this is called विद्युत धारा का चुंबकीय प्रभाव. Hans Christian Oersted was the scientist who first observed in 1820 that a compass needle deflects when electric current flows through a nearby wire.

A magnetic field is the region around a magnet or a current-carrying conductor where magnetic force can be experienced. Magnetic field lines are imaginary lines used to represent the direction and strength of a magnetic field. The field lines emerge from the north pole and merge at the south pole outside the magnet, and they never intersect each other.

A solenoid is a coil of many circular turns of insulated copper wire wrapped closely in the shape of a cylinder. When current flows through a solenoid, it behaves like a bar magnet with a north pole at one end and a south pole at the other. The magnetic field inside a solenoid is uniform and strong.

An electromagnet is a temporary magnet formed by passing electric current through a solenoid wound around a soft iron core. Electromagnets are used in electric bells, cranes for lifting heavy iron scrap, and in MRI machines in hospitals. The strength of an electromagnet can be increased by increasing the current or by increasing the number of turns in the coil.`,
  },
  {
    page: 4,
    text: `Force on a Current-Carrying Conductor

A current-carrying conductor placed in a magnetic field experiences a force. Fleming's left-hand rule is a rule used to find the direction of force on a current-carrying conductor in a magnetic field. According to this rule, if the forefinger points in the direction of the magnetic field and the middle finger points in the direction of current, then the thumb points in the direction of motion or force.

An electric motor is a device that converts electrical energy into mechanical energy. Electric motors are used in fans, washing machines, mixers and electric vehicles. The working of an electric motor is based on the force experienced by a current-carrying conductor in a magnetic field.

Electromagnetic induction is the process of generating electric current in a conductor by changing the magnetic field around it. Michael Faraday discovered electromagnetic induction in 1831. An electric generator is a device that converts mechanical energy into electrical energy using electromagnetic induction. Generators in power stations produce the electricity that reaches our homes.

Remember the key difference: a motor converts electrical energy to mechanical energy, while a generator converts mechanical energy to electrical energy. Both devices use coils, magnets and the interaction between electricity and magnetism, but in opposite directions.`,
  },
];

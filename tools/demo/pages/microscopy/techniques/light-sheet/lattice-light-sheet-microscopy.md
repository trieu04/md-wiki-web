# Lattice light-sheet microscopy

**Lattice light-sheet microscopy** is a modified version of light sheet fluorescence microscopy that increases image acquisition speed while decreasing damage to cells caused by phototoxicity. This is achieved by using a structured light sheet to excite fluorescence in successive planes of a specimen, generating a time series of 3D images which can provide information about dynamic biological processes.[^r33d770][^r795088]

It was developed in the early 2010s by a team led by Eric Betzig.[^r33d770] According to an interview conducted by *The Washington Post*, Betzig believes that this development will have a greater impact than the work that earned him the 2014 Nobel Prize in Chemistry for "the development of super-resolution fluorescence microscopy".[^r313fd9]

## Setup of Lattice Light-sheet Fluorescence Microscopy

Lattice light sheet microscopy is a novel combination of techniques from Light sheet fluorescence microscopy, Bessel beam microscopy, and Super-resolution microscopy (specifically structured illumination microscopy, SIM[^rb7c0c4]).

In lattice light sheet microscopy, very similarly to light sheet microscopy, the illumination of the sample occurs perpendicular to the image detection. Initially the light sheet is formed by stretching the linearly polarized circular input beam with a pair of cylindrical lenses along the x axis and then compressing it with an additional pair of lenses along the z axis.[^rd309bf] This modification creates a thin sheet of light that is then projected onto a binary ferroelectric spatial light modulator (SLM). The SLM is a device that spatially varies the waveform of a beam of light. The light that is reflected back from the SLM is used to eliminate unwanted diffraction. Diffraction is eliminated by the transform lens that creates a Fraunhofer diffraction pattern from the reflected light at an opaque mask containing a transparent annulus.[^rd309bf] Optical lattices are two or three dimensional interference patterns, which here are produced by the transparent annular ring. The mask is conjugate to x and z galvanometers. This quality of the microscope is important for the dithered mode of operation, where the light sheet must be oscillated within the x axis.

The lattice light-sheet microscope has two modes of operation: In the dithered mode, the light sheet is rapidly scanned along the x axis and only one image is recorded per Z plane, at normal diffraction limited resolutions.[^r33d770] The second mode of operation is the structured illumination microscopy mode (SIM). SIM is a technique where a grid pattern of excitation light is superimposed on the sample and rotated in steps between the capture of each image.[^rb7c0c4][^rda2b12][^ref307a] These images are then processed via an algorithm to produce a reconstructed image past the limit of diffraction that is built into our optical instruments.

## Theory

Lattice light sheet microscopy can be viewed as an improvement of Bessel beam light sheet microscopes[^rad9fbc] in terms of axial resolution (also termed resolution in z). In Bessel beam light sheet microscopes, a non-diffracting Bessel beam is first created then dithered in the x direction to produce a sheet. However, the lobes of a Bessel functions carry as much energy as the central spot, resulting in illumination out of the depth of field of the observation objective.

Lattice light sheet microscopy aims at reducing the intensity of the outer lobes of the Bessel functions by destructive interference. To do so, a two-dimensional lattice of regularly spaced Bessel beams is created. Then, destructive interference can be triggered by carefully tuning the spacing between the beams (that is, the period of the lattice).

Practically, the lattice of interfering Bessel beams is engineered by a spatial light modulator (SLM), a liquid-crystal device whose individual pixels can be switched on and off to display a binary pattern. Due to the matrix nature of the SLM, the generated pattern contains many unwanted frequencies. Thus, these are filtered out by the means of an annulus placed in a plane conjugated with the back focal plane of the objective (Fourier domain).

Finally, to obtain a uniform intensity at the sample rather than a lattice, the sheet is dithered using a galvanometer oscillating in the x direction.

## Improvements On Other Methods

Lattice Light-Sheet Microscopy combines high resolution and clarity at high image acquisition speed, without damaging samples through photobleaching.[^r33d770] Photobleaching is a major and highly common problem in fluorescence microscopy wherein fluorescent tags will lose their ability to emit photons upon repeated excitation. Unlike common fluorescence microscopes, samples in a Lattice Light-Sheet Microscope experience photobleaching at a rate drastically reduced when compared to conventional techniques (In conventional techniques, this results in an image signal that gets weaker over the course of multiple excitations). This allows for longer exposures without loss of signal, which in turn allows for video to be captured at over longer periods of time. The Lattice method also has the ability to resolve 200 to 1000 planes per second, an extremely fast imaging rate that allows continuous video capture. This capture rate is one order of magnitude faster than Bessel beam excitation, and two orders of magnitude faster than Spinning Disk Confocal Microscopy.[^r33d770] These two advantages combine to allow researchers to take very detailed movies over long periods of time.

## Limitations

Lattice light sheet microscopy is limited to transparent and thin samples to achieve good image quality. The quality of image acquired degrades with imaging depth. This phenomenon occurs due to sample-induced aberrations, and it has been proposed that imaging samples to beyond 20 to 100 μm will require adaptive optics.[^r33d770]

### Resolution

- SIM: 150 nm by 230 nm xy resolution, 280 nm z resolution
- Dithered: 230 nm by 230 nm xy resolution, ~370 nm z resolution

### Contrast

- Because the excitation band is ~1.0 micron in width, and the focal depth of the detection objective is ~1.1 microns deep, the majority of illuminated molecules are in the focal plane.

### Depth into sample

- Imaging beyond 20–100 microns in depth is theorized to be possible through combining lattice light-sheet technology with adaptive optics.

## Applications

Lattice light sheet microscopy is useful for in-vivo cellular localization and super resolution. Lattice light sheets' confined excitation band keeps nearly all illuminated cells in focus. The reduction of large, out of focus spots allow precise tracking of individual cells at a high molecular density, a capability unattainable through previous microscopy methods.[^r33d770] Consequently, lattice light sheet is being used for a number of dynamic cellular interactions. The decrease in phototoxicity has created opportunities to study the subcellular processes of embryos without damaging their living tissues. Studies have examined and quantified the extent of the highly variable growth patterns of microtubules throughout mitosis. Dictyostelium discoideum (slime mold) cells were imaged during their rapid chemotactic movement toward one another and the initial contact.

The aggregation of T cell and target cells was observed, along with the subsequent formation of the immunological synapse. The advancements of the lattice sheet method revealed three-dimensional movement patterns of actin as well as lamellipodial protrusion in these interactions. The increase in imaging speed also allowed the observation of fast moving neutrophils through the extracellular matrix in another study(2022)..

The technique, along with chemical and genetic manipulation techniques, was used to capture a live image of a virus (a virus that was engineered to spike COVID-19 proteins) infecting a cell, by injecting its genetic material into the cell's endosome for the first time, at Harvard Medical School, in cooperation with other institutions.[^r4a82a4][^r5f4744]

## Future work

The technique is being actively developed at the Janelia Research Campus of the Howard Hughes Medical Institute.[^r211a27] Eric Betzig has stated that his goal is to combine his work on microscopy to develop a "high-speed, high-resolution, low-impact tool that can look deep inside biological systems."[^r313fd9] Penetration deeper than 20–100 μm may be achieved by combining lattice light-sheet microscopy with adaptive optics.[^r33d770]

[^r33d770]: Lattice light-sheet microscopy: Imaging molecules to embryos at high spatiotemporal resolution. Science (2014). doi:10.1126/science.1257998.

[^r795088]: New Microscope Collects Dynamic Images of the Molecules that Animate Life. Howard Hughes Medical Institute (2014). https://www.hhmi.org/news/new-microscope-collects-dynamic-images-molecules-animate-life.

[^r313fd9]: Weeks after winning a Nobel Prize for his microscope, Eric Betzig just revolutionized microscopy again. Washington Post Speaking of Science blog (2014). https://www.washingtonpost.com/news/speaking-of-science/wp/2014/10/23/weeks-after-winning-a-nobel-prize-for-his-microscope-eric-betzig-just-revolutionized-microscopy-again/.

[^rb7c0c4]: Super‐resolution through illumination by diffraction‐born evanescent waves. Applied Physics Letters (1995). doi:10.1063/1.113814. https://aip.scitation.org/doi/10.1063/1.113814.

[^rd309bf]: Chen, B.-C.; Legant, W. R.; Wang, K.; Shao, L.; Milkie, D. E.; Davidson, M. W.; Janetopoulos, C.; Wu, X. S.; Hammer, J. A.; Liu, Z.; English, B. P.; Mimori-Kiyosue, Y.; Romero, D. P.; Ritter, A. T.; Lippincott-Schwartz, J.; Fritz-Laylin, L.; Mullins, R. D.; Mitchell, D. M.; Bembenek, J. N.; Reymann, A.-C.; Bohme, R.; Grill, S. W.; Wang, J. T.; Seydoux, G.; Tulu, U. S.; Kiehart, D. P.; Betzig, E. (23 October 2014). "Lattice light-sheet microscopy: Imaging molecules to embryos at high spatiotemporal resolution," Supplementary Materials. Science 346 (6208): 1257998–1257998.

[^rda2b12]: U.S. Pat. No. 5,666,197: Apparatus and methods employing phase control and analysis of evanescent illumination for imaging and metrology of subwavelength lateral surface topography; September 1997; John M. Guerra. Assigned to Polaroid Corp.

[^ref307a]: Three-dimensional resolution doubling in wide-field fluorescence microscopy by structured illumination.. Biophysical Journal (2008). doi:10.1529/biophysj.107.120345.

[^rad9fbc]: Rapid three-dimensional isotropic imaging of living cells using Bessel beam plane illumination. Nature Methods (2011). doi:10.1038/nmeth.1586.

[^r4a82a4]: Breaking and Entering. https://hms.harvard.edu/news/breaking-entering.

[^r5f4744]: SARS-CoV-2 requires acidic pH to infect cells. Proceedings of the National Academy of Sciences (2022). doi:10.1073/pnas.2209514119.

[^r211a27]: Microscopes for the Masses. HHMI Bulletin. https://www.hhmi.org/bulletin/winter-2015/microscopes-masses.

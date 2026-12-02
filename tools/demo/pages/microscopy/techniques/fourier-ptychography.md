# Fourier ptychography

**Fourier ptychography** is a computational imaging technique based on optical microscopy that consists in the synthesis of a wider [[microscopy/optics/numerical-aperture|numerical aperture]] from a set of full-field images acquired at various coherent illumination angles,[^rc3d851][^r880542]
resulting in increased resolution compared to a conventional microscope.

Each image is acquired under the illumination of a coherent light source at various angles of incidence (typically from an array of LEDs); the acquired image set is then combined using an iterative phase retrieval algorithm into a final high-resolution image that can contain up to a billion pixels (a gigapixel) with diffraction-limited resolution, resulting in a high space-bandwidth product.

Fourier ptychography reconstructs the complex image of the object (with quantitative phase information), but contrary to holography, it is a non-interferometric imaging technique and thus often easier to implement.

The name "ptychography" comes from the ancient Greek word πτυχή ("ptychē", meaning "to fold", also found in the word triptych), because the technique is based on multiple "views" of the object.

## Image reconstruction algorithms

The image reconstruction algorithms are based on iterative phase retrieval,[^r832829] either related to the Gerchberg–Saxton algorithm or based on convex relaxation methods.[^r2185c2] Like real space ptychography, the solution of the phase problem relies on the same mathematical shift invariance constraint, except in Fourier ptychography it is the diffraction pattern in the back focal plane that is moving with respect to the back-focal plane aperture. (In traditional ptychography the illumination moves with respect to the specimen.) Many reconstruction algorithms used in real-space ptychography are therefore used in Fourier ptychography, most commonly PIE[^rb980b2][^rd69311] and variants such as ePIE[^r3f364a] and 3PIE.[^r6676af] Variants of these algorithms allow for simultaneous reconstruction of the pupil function of an optical system,[^rbdc491] allowing for the **correction of the aberrations of the microscope objective**, and diffraction tomography[^r68d5de] which permits the 3D reconstruction of thin sample objects without requiring the angular sample scanning needed for CT scans.

## Advantages

Fourier ptychography can be easily implemented on a conventional optical microscope by replacing the illumination source by an array of LED and improve the optical resolution by a factor 2 (with only bright-field illumination) or more (when including dark-field images to the reconstruction.)

A major advantage of Fourier ptychography is the ability to use a microscope objective with a lower [[microscopy/optics/numerical-aperture|numerical aperture]] without sacrificing the resolution. The use of a lower numerical aperture allows for larger field of view, larger depth of focus, and larger working distance. Moreover, it enables effective numerical aperture larger than 1 without resorting to oil immersion.[^r50e9f7]

## Relation to ptychography

Contrary to Fourier ptychography, (conventional) ptychography swaps the role of the focus element, from an [[microscopy/optics/objective-optics|objective]] to become a condenser, and relies on the acquisition of diffractograms with illumination position diversity. However, the two techniques are both based on the determination of the angular spectrum of the object through a phase retrieval procedure,[^rba3367] and inherently reconstruct the same information.
Therefore, Fourier ptychography and conventional ptychography provides a bridge between coherent diffraction imaging and full-field microscopy.

[^rc3d851]: Wide-field, high-resolution Fourier ptychographic microscopy. Nature Photonics (2013). doi:10.1038/nphoton.2013.187.

[^r880542]: Computational microscopy with coherent diffractive imaging and ptychography. Nature (2025). doi:10.1038/s41586-024-08278-z. https://www.nature.com/articles/s41586-024-08278-z.

[^r832829]: Experimental robustness of Fourier ptychography phase retrieval algorithms. Optics Express (2015). doi:10.1364/OE.23.033214.

[^r2185c2]: Solving ptychography with a convex relaxation. New Journal of Physics (2015). doi:10.1088/1367-2630/17/5/053044.

[^rb980b2]: Movable Aperture Lensless Transmission Microscopy: A Novel Phase Retrieval Algorithm. Physical Review Letters (2004). doi:10.1103/PhysRevLett.93.023903.

[^rd69311]: A phase retrieval algorithm for shifting illumination. Applied Physics Letters (2004). doi:10.1063/1.1823034.

[^r3f364a]: An improved ptychographical phase retrieval algorithm for diffractive imaging. Ultramicroscopy (2009). doi:10.1016/j.ultramic.2009.05.012.

[^r6676af]: Ptychographic transmission microscopy in three dimensions using a multi-slice approach. JOSA A (2012). doi:10.1364/JOSAA.29.001606.

[^rbdc491]: Embedded pupil function recovery for Fourier ptychographic microscopy. Optics Express (2014). doi:10.1364/OE.22.004960.

[^r68d5de]: Diffraction tomography with Fourier ptychography. Optica (2016). doi:10.1364/OPTICA.3.000827.

[^r50e9f7]: High numerical aperture Fourier ptychography: Principle, implementation and characterization. Optics Express (2015). doi:10.1364/OE.23.003472.

[^rba3367]: A phase space model of Fourier ptychographic microscopy Roarke. Optics Express (2014). doi:10.1364/OE.22.000338.

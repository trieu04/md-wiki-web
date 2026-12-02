# Numerical aperture

In optics, the **numerical aperture** (**NA**) of an optical system is a dimensionless number that characterizes the range of angles over which the system can accept or emit light. By incorporating index of refraction in its definition, NA has the property that it is constant for a beam as it goes from one material to another, provided there is no refractive power at the interface (e.g., a flat interface). The exact definition of the term varies slightly between different areas of optics. Numerical aperture is commonly used in microscopy to describe the acceptance cone of an [[microscopy/optics/objective-optics|objective]] (and hence its light-gathering ability and resolution), and in fiber optics, in which it describes the range of angles within which light that is incident on the fiber will be transmitted along it.

## General optics

In most areas of optics, and especially in microscopy, the numerical aperture of an optical system such as an [[microscopy/optics/objective-optics|objective lens]] is defined by

$\mathrm{NA} = n \sin \theta,$

where *n* is the index of refraction of the medium in which the lens is working (1.00 for air, 1.33 for pure water, and typically 1.52 for immersion oil;[^r822ea1] see also list of refractive indices), and *θ* is the half-angle of the maximum cone of light that can enter or exit the lens. In general, this is the angle of the real marginal ray in the system. Because the index of refraction is included, the NA of a pencil of rays is an invariant as a pencil of rays passes from one material to another through a flat surface. This can be shown by rearranging Snell's law to find that *n* sin *θ* is constant across an interface; .

In air, the angular aperture of the lens, $a = 2 \theta$, is approximately twice this value (within the paraxial approximation). The NA is generally measured with respect to a particular object or image point and will vary as that point is moved. In microscopy, NA generally refers to object-space numerical aperture unless otherwise noted.

In microscopy, NA is important because it indicates the resolving power of a lens. The size of the finest detail that can be resolved (the *resolution*) is proportional to *λ*/2NA, where *λ* is the wavelength of the light. A lens with a larger numerical aperture will be able to visualize finer details than a lens with a smaller numerical aperture. Assuming quality (diffraction-limited) optics, lenses with larger numerical apertures collect more light and will generally provide a brighter image but will provide shallower depth of field.

Numerical aperture is used to define the "pit size" in optical disc formats.[^rec2242]

Increasing the magnification and the numerical aperture of the objective reduces the working distance, i.e. the distance between front lens and specimen.

### Numerical aperture versus f-number

Numerical aperture is not typically used in photography. Instead, the angular aperture $a = 2 \theta$ of a lens (or an imaging mirror) is expressed by the f-number, written , where N is the f-number given by the ratio of the focal length f to the diameter of the entrance pupil *D*:

$N = \frac{f}{D}.$

This ratio is related to the image-space numerical aperture when the lens is focused at infinity.[^re3fa2d] Based on the diagram at the right, the image-space numerical aperture of the lens is:

$\text{NA}_\text{i} = n \sin \theta = n \sin \left[ \arctan \left( \frac{D}{2f} \right) \right] \approx n \frac{D}{2f},$

thus , assuming normal use in air (*n* 1).

The approximation holds when the numerical aperture is small, but it turns out that for well-corrected optical systems such as camera lenses, a more detailed analysis shows that *N* is almost exactly equal to 1/(2NAi) even at large numerical apertures. As Rudolf Kingslake explains, "It is a common error to suppose that the ratio [*D*/2*f*] is actually equal to tan *θ*, and not sin *θ* ... The tangent would, of course, be correct if the principal planes were really plane. However, the complete theory of the Abbe sine condition shows that if a lens is corrected for coma and spherical aberration, as all good photographic objectives must be, the second principal plane becomes a portion of a sphere of radius f centered about the focal point".[^rbe02af] In this sense, the traditional thin-lens definition and illustration of f-number is misleading, and defining it in terms of numerical aperture may be more meaningful.

### Working (effective) f-number

The f-number describes the light-gathering ability of the lens in the case where the marginal rays on the object side are parallel to the axis of the lens. This case is commonly encountered in photography, where objects being photographed are often far from the camera. When the object is not distant from the lens, however, the image is no longer formed in the lens's focal plane, and the f-number no longer accurately describes the light-gathering ability of the lens or the image-side numerical aperture. In this case, the numerical aperture is related to what is sometimes called the "working f-number" or "effective f-number".

The working f-number is defined by modifying the relation above, taking into account the magnification from object to image:

$\frac{1}{2 \text{NA}_\text{i}} = N_\text{w} = \left(1 - \frac{m}{P}\right) N,$

where *N*w is the working f-number, *m* is the lens's magnification for an object a particular distance away, *P* is the pupil magnification, and the NA is defined in terms of the angle of the marginal ray as before.[^re3fa2d][^r6d9ac4] The magnification here is typically negative, and the pupil magnification is most often assumed to be 1 — as Allen R. Greenleaf explains, "Illuminance varies inversely as the square of the distance between the exit pupil of the lens and the position of the plate or film. Because the position of the exit pupil usually is unknown to the user of a lens, the rear conjugate focal distance is used instead; the resultant theoretical error so introduced is insignificant with most types of photographic lenses."[^r5784ab]

In photography, the factor is sometimes written as 1 + *m*, where *m* represents the absolute value of the magnification; in either case, the correction factor is 1 or greater. The two equalities in the equation above are each taken by various authors as the definition of working f-number, as the cited sources illustrate. They are not necessarily both exact, but are often treated as if they are.

Conversely, the object-side numerical aperture is related to the f-number by way of the magnification (tending to zero for a distant object):

$\frac{1}{2 \text{NA}_\text{o}} = \frac{m - P}{mP} N.$

## Laser physics

In laser physics, numerical aperture is defined slightly differently. Laser beams spread out as they propagate, but slowly. Far away from the narrowest part of the beam, the spread is roughly linear with distance—the laser beam forms a cone of light in the "far field". The relation used to define the NA of the laser beam is the same as that used for an optical system,

$\text{NA} = n \sin \theta,$

but *θ* is defined differently. Laser beams typically do not have sharp edges like the cone of light that passes through the aperture of a lens does. Instead, the irradiance falls off gradually away from the center of the beam. It is very common for the beam to have a Gaussian profile. Laser physicists typically choose to make *θ* the *divergence* of the beam: the far-field angle between the beam axis and the distance from the axis at which the irradiance drops to *e*−2 times the on-axis irradiance. The NA of a Gaussian laser beam is then related to its minimum spot size ("beam waist") by

$\text{NA} \simeq \frac{\lambda_0}{\pi w_0},$

where *λ*0 is the vacuum wavelength of the light, and 2*w*0 is the diameter of the beam at its narrowest spot, measured between the *e*−2 irradiance points ("Full width at *e*−2 maximum of the intensity"). This means that a laser beam that is focused to a small spot will spread out quickly as it moves away from the focus, while a large-diameter laser beam can stay roughly the same size over a very long distance. See also: Gaussian beam width.

## Fiber optics

A multi-mode optical fiber will only propagate light that enters the fiber within a certain range of angles, known as the acceptance cone of the fiber. The half-angle of this cone is called the acceptance angle, *θ*max. For step-index multimode fiber in a given medium, the acceptance angle is determined only by the indices of refraction of the core, the cladding, and the medium:
$n \sin \theta_\max = \sqrt{n_\text{core}^2 - n_\text{clad}^2},$
where *n* is the refractive index of the medium around the fiber, *n*core is the refractive index of the fiber core, and *n*clad is the refractive index of the cladding. While the core will accept light at higher angles, those rays will not totally reflect off the core–cladding interface, and so will not be transmitted to the other end of the fiber. The derivation of this formula is given below.

When a light ray is incident from a medium of refractive index n to the core of index *n*core at the maximum acceptance angle, Snell's law at the medium–core interface gives
$n\sin\theta_\max = n_\text{core}\sin\theta_r.\$

From the geometry of the above figure we have:
$\sin\theta_{r} = \sin\left({90^\circ} - \theta_{c}\right) = \cos\theta_{c}$

where
$\theta_{c} = \arcsin \frac{n_\text{clad}}{n_\text{core}}$

is the critical angle for total internal reflection.

Substituting cos *θ**c* for sin *θ**r* in Snell's law we get:
$\frac{n}{n_\text{core}}\sin\theta_\max = \cos\theta_{c}.$

By squaring both sides
$\frac{n^{2}}{n_\text{core}^{2}}\sin^{2}\theta_\max = \cos^{2}\theta_{c} = 1 - \sin^{2}\theta_{c} = 1 - \frac{n_\text{clad}^{2}}{n_\text{core}^{2}}.$

Solving, we find the formula stated above:

$n \sin \theta_\max = \sqrt{n_\text{core}^2 - n_\text{clad}^2},$

This has the same form as the numerical aperture in other optical systems, so it has become common to *define* the NA of any type of fiber to be
$\mathrm{NA} = \sqrt{n_\text{core}^2 - n_\text{clad}^2},$

where *n*core is the refractive index along the central axis of the fiber. Note that when this definition is used, the connection between the numerical aperture and the acceptance angle of the fiber becomes only an approximation. In particular, "NA" defined this way is not relevant for single-mode fiber.[^r9b1971][^rcd90b7] One cannot define an acceptance angle for single-mode fiber based on the indices of refraction alone.

The number of bound modes, the mode volume, is related to the normalized frequency and thus to the numerical aperture.

In multimode fibers, the term *equilibrium numerical aperture* is sometimes used. This refers to the numerical aperture with respect to the extreme exit angle of a ray emerging from a fiber in which equilibrium mode distribution has been established.

[^r822ea1]: Immersion oil and the microscope (1985). https://cargille.com/wp-content/uploads/2018/03/Immersion_Oil_and_the_Microscope.pdf.

[^rec2242]: ["High-def Disc Update: Where things stand with HD DVD and Blu-ray"](http://www.crutchfieldadvisor.com/S-UNO5yLxzuZf/learningcenter/home/hd_blu.html?page=2) by Steve Kindig, *Crutchfield Advisor*. Accessed 2008-01-18.

[^re3fa2d]: Field Guide to Geometrical Optics. SPIE (2004). https://books.google.com/books?id=1YfZNWZAwCAC&pg=PA29.

[^rbe02af]: Lenses in photography: the practical guide to optics for photographers. Case-Hoyt, for Garden City Books (1951).

[^r6d9ac4]: Field Guide to Illumination. SPIE (2007). https://books.google.com/books?id=Ax0RqdqeDG0C&q=working-f-number+aperture&pg=PP14.

[^r5784ab]: Photographic Optics. The Macmillan Company (1950). https://books.google.com/books?id=L4dtAAAAIAAJ&q=intitle:optics+inauthor:greenleaf+%22position+of+the+exit+pupil%22.

[^r9b1971]: Numerical Aperture. RP Photonics Encyclopedia. doi:10.61835/fov. https://www.rp-photonics.com/numerical_aperture.html#:~:text=For%20a%20single%2Dmode%20fiber,straight%20form%20due%20to%20scattering.).

[^rcd90b7]: Beam Divergence from an SMF-28 Optical Fiber. Naval Research Lab (2006). https://apps.dtic.mil/sti/citations/ADA456331.

# CellProfiler

**CellProfiler**[^r8b5ae5][^r6631ea] is free, open-source software designed to enable biologists without training in computer vision or programming to quantitatively measure phenotypes from thousands of images automatically. Advanced algorithms for image analysis are available as individual modules that can be placed in sequential order together to form a pipeline; the pipeline is then used to identify and measure
biological objects and features in images, particularly those obtained through fluorescence microscopy.

Distributions are available for Microsoft Windows, macOS, and Linux. The source code for CellProfiler is freely available.[^r0e6504] CellProfiler is developed by the Broad Institute's Imaging Platform.[^r026ce0]

## Features

CellProfiler can read and analyze most common microscopy image formats.[^r245d96] Biologists typically use CellProfiler to identify objects of interest (e.g. cells, colonies, *C. elegans* worms) and then measure their properties of interest.[^r177e2d] Specialized modules for illumination correction may be applied as pre-processing step to remove distortions due to uneven lighting.[^r67993e] Object identification (segmentation) is performed through machine learning or image thresholding, recognition and division of clumped objects, and removal or merging of objects on the basis of size or shape.[^r8521f5] Each of these steps are customizable by the user for their unique image assay.

A wide variety of measurements can be generated for each identified cell or subcellular compartment, including morphology, intensity, and texture among others. These measurements are accessible by using built-in viewing and plotting data tools, exporting in a comma-delimited spreadsheet format,[^r782b55] or importing into a MySQL or SQLite database.[^r47f245]

CellProfiler interfaces with the high-performance scientific libraries NumPy and SciPy for many mathematical operations, the Open Microscopy Environment[^r81f7b9] Consortium’s Bio-Formats library for reading more than 100 image file formats, ImageJ for use of plugins and macros, and ilastik for pixel-based classification.[^r67c165] While designed and optimized for large numbers of two-dimensional images (the most common high-content screening image format), CellProfiler supports analysis of small-scale experiments and [[microscopy/techniques/time-lapse-microscopy|time-lapse]] movies.[^r5a2639]

## History

CellProfiler was released in December 2005 by scientists from the Whitehead Institute for Biomedical Research and Massachusetts Institute of Technology.[^r8a64a5] It is currently developed and maintained by the Cimini Lab at the Imaging Platform of the Broad Institute.[^rb1d1eb]

Originally developed in MATLAB,[^r8a64a5] it was re-written in Python and released as CellProfiler 2.0 in 2010.[^r6631ea] Version 3.0, supporting volumetric analysis of 3D image stacks and optional deep learning modules, was released in October 2017.[^r0aaa81] CellProfiler 4.0 was released in September 2020 and focused on speed, usability, and utility improvements with most notable example of migration to Python 3.[^r5a8a9f]

## Community

Because CellProfiler is a free, open-source project, anyone can develop their own image processing algorithms as a new module for CellProfiler and contribute it to the project.[^rcdb6d0] The CellProfiler website contains a forum for discussion where new users can have their questions answered, usually by the creators of the project.[^r80c110]

[^r8b5ae5]: CellProfiler: image analysis software for identifying and quantifying cell phenotypes. Genome Biology (2006). doi:10.1186/gb-2006-7-10-r100.

[^r6631ea]: Improved structure, function and compatibility for CellProfiler: modular high-throughput image analysis software. Bioinformatics (2011). doi:10.1093/bioinformatics/btr095.

[^r0e6504]: CellProfiler wiki. GitHub (2016). https://github.com/CellProfiler/CellProfiler/wiki.

[^r026ce0]: Imaging Platform. Broad Institute (2018). http://www.broadinstitute.org/science/platforms/imaging/imaging-platform.

[^r245d96]: CellProfiler — Bio-Formats 5.2.1 documentation. www.openmicroscopy.org. http://www.openmicroscopy.org/site/support/bio-formats5.2/users/cellprofiler/.

[^r177e2d]: CellProfiler: free, versatile software for automated biological image analysis. BioTechniques (2007). doi:10.2144/000112257.

[^r67993e]: Pipeline for illumination correction of images for high-throughput microscopy. Journal of Microscopy (2014). doi:10.1111/jmi.12178.

[^r8521f5]: IdentifyPrimaryObjects. d1zymp9ayga15t.cloudfront.net. http://d1zymp9ayga15t.cloudfront.net/CPmanual/IdentifyPrimaryObjects.html.

[^r782b55]: ExportToSpreadsheet. d1zymp9ayga15t.cloudfront.net. http://d1zymp9ayga15t.cloudfront.net/CPmanual/ExportToSpreadsheet.html.

[^r47f245]: ExportToDatabase. d1zymp9ayga15t.cloudfront.net. http://d1zymp9ayga15t.cloudfront.net/CPmanual/ExportToDatabase.html.

[^r81f7b9]: Open Microscopy Environment. http://openmicroscopy.org.

[^r67c165]: CellProfiler/CellProfiler. GitHub. https://github.com/CellProfiler/CellProfiler/wiki/How-to-use-Pixel-Classification-in-CellProfiler.

[^r5a2639]: CellProfiler Tracer: exploring and validating high-throughput, time-lapse microscopy image data. BMC Bioinformatics (2015). doi:10.1186/s12859-015-0759-x.

[^r8a64a5]: What Is the Key Best Practice for Collaborating with a Computational Biologist?. Cell Systems (2016). doi:10.1016/j.cels.2016.07.006.

[^rb1d1eb]: Cimini Lab. https://cimini-lab.broadinstitute.org/.

[^r0aaa81]: CellProfiler 3.0 release: faster, better, and 3D. CellProfiler Blog (2017). https://blog.cellprofiler.org/2017/10/16/cellprofiler-3-0-release-faster-better-and-3d/.

[^r5a8a9f]: CellProfiler 4.0 Release: Improvements in speed, utility, and usability. carpenterlab.broadinstitute.org. https://carpenterlab.broadinstitute.org/blog/cellprofiler-40-release-improvements-speed-utility-and-usability.

[^rcdb6d0]: CellProfiler/CellProfiler. GitHub. https://github.com/CellProfiler/CellProfiler/wiki/Module-structure-and-data-storage-retrieval.

[^r80c110]: CellProfiler. forum.cellprofiler.org. http://forum.cellprofiler.org/.

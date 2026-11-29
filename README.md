# Remeshing Lab

An interactive app for experimenting with **remeshing algorithms** and their parameters. The author uses it as a teaching tool in a *geometry processing* course at UPC.

The app shows side-by-side the **Original mesh** and the **Remeshed result**. Its main purpose is to allow students to see the effect of key choices:

- the remeshing method: **Isotropic remeshing**, **Quad-dominant remeshing**, **Dual contouring**, or **Restricted Delaunay**;
- the target size or sampling resolution, quality criteria, and other method parameters; and
- the rules used to size, align, smooth, or refine the mesh, through editable JavaScript functions.

Students can experiment with these choices, inspect intermediate steps, and visualize mesh quality in multiple ways. 

The app includes predefined meshes and supports importing OBJ files. Imported meshes and edited code stay in the browser (this demo has no backend). 

[![Remeshing Lab compares tessellations, visualizes mesh quality, and explores remeshing algorithms.](demo.gif)](https://carlosandujar.github.io/remeshing-methods-demo/)

[See live demo](https://carlosandujar.github.io/remeshing-methods-demo/)

## Using the app

To run the app on your computer, use Node.js 20 or newer and run `npm start` from the project folder. Open [http://127.0.0.1:4174](http://127.0.0.1:4174/). You can also serve the `app/` folder with any static HTTP server. Opening `index.html` directly does not work. No package installation or build is needed to use the app.

1. Choose a **Model**, or use **Import OBJ** to open your own mesh. The original retains its polygonal faces. **Mesh details** explains topology issues. Dual contouring and restricted Delaunay require a closed surface; restricted Delaunay does not support protected curves or corners.
2. Choose an **Algorithm**, adjust its parameters, and press **Run remeshing**. Try different target lengths, alignment settings, grid resolutions, or refinement criteria to see how they affect the result. Each algorithm retains its own parameters and code drafts while switching.
3. Rotate, pan, or zoom either view to inspect both meshes from the same viewpoint. Use **Edges**, **Features**, and **Vertices** to examine their structure. Sharp-feature protection is available in the isotropic and quad-dominant methods.
4. Use **Color by** to visualize face quality, vertex valence, edge length, face area, or surface distance. The histograms use matching scales. The **Mesh quality** panel compares measurements before and after remeshing. Choose a **Pick** mode and click a face, edge, or vertex to inspect it independently in either view.
5. Use the evolution slider or playback buttons to explore recorded steps. The quad-dominant method can display its direction field and candidate diagonals. Dual contouring exposes cells, signs, Hermite samples, and **Inspect cell**. Restricted Delaunay displays samples, the chosen facet, its Voronoi dual and empty ball, with **Inspect facet** for numeric values.
6. Explore the **Key functions** code editor to see and edit the selected method's rules. Press **Apply & run** or **Ctrl+Enter** to try your changes. Hover or focus controls for tooltips, and open **Guide** for suggested experiments.


## More details

The rest of the documentation is in the `docs/` folder. **Disclaimer: the rest of the docs files were AI-generated with little or no human editing.** 

See the [Classroom guide](docs/CLASSROOM_GUIDE.md) for experiments on triangle regularization, quad alignment, dual contouring, and restricted Delaunay refinement.

See [Editable functions](docs/EDITABLE_FUNCTIONS.md) for the data available to each JavaScript function and the rules for its return value.

See [Technical and implementation details](docs/TECHNICAL.md) for geometry processing, metrics, execution, and tests, and [Static distribution](docs/DEPLOYMENT.md) for hosting instructions.

These are teaching implementations with documented simplifications. See [Quad-dominant remeshing and dual contouring](docs/ALGORITHMS_5_6.md) and [Restricted Delaunay](docs/RESTRICTED_DELAUNAY.md) for their references, assumptions, and limitations. The isotropic method implements the remeshing component of Botsch–Kobbelt, without the multiresolution modeling application. Preset density targets are uniform; adaptive density is left for future work.

## Credits and AI-Assisted Development

The original concept, user interface design, software architecture, and specification of the application's core functionality were conceived and defined by **C. Andújar**.

**AI implementation disclaimer:** The software implementation and accompanying documentation were developed using AI-assisted code generation with **OpenAI Codex**, based on the author's design, specifications, and iterative guidance.

**Acknowledgements:**
The anatomical example is based on MakeHuman assets released under CC0; see [model credits](app/examples/CREDITS.md). Third-party libraries and their licenses are listed in [Third-party notices](THIRD_PARTY_NOTICES.md).

## License

The application code and associated documentation are released under the [MIT License](LICENSE).

The MakeHuman-derived anatomical model retains its [CC0 license](app/examples/MAKEHUMAN-CC0.txt) and [credits](app/examples/CREDITS.md). Third-party libraries retain their respective licenses.

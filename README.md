# ImagePixelViewer: Image Viewer for Bio Images
**This is the fully-AI generated codes. (Gemini 3 pro)**

## What is this?

I just wanted to see the brief and fast visualization for several samples.  

![Image](assets/main-page.png "Main page")
If you start this app, you can see this screen.  
Using this app, you can visualize images.  
TIFF, image formats (png, jpg, ..) are supported.  
  
There are two menus: 1) Single Analysis and 2) Image Comparison.

### Single Analysis
![Image](assets/Image-analysis.png "Single Image Analysis")
If you upload any images, you can get this result.    
The screen can show 1) RGB histgoram of the image, 2) Fourier spectrum visualization, and 3) bit-depth information.  

### Image Comparison
![Image](assets/scattering-comparison.png "Image comparison")
This page supports the numerical comparison between the uploaded two images.  
For inverse problems like clean images-degraded images, you can get brief quality gap.



## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`

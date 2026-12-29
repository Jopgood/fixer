//! How a photo looks, through macOS Vision. It's built in, so this works offline.

use super::sharpness::sharpness;
use super::{Look, imageio};
use crate::error::{Error, Result};
use objc2::AnyThread;
use objc2::rc::autoreleasepool;
use objc2_core_foundation::{CGPoint, CGRect, CGSize};
use objc2_core_graphics::{CGBitmapContextCreate, CGColorSpace, CGContext, CGImage};
use objc2_foundation::{NSArray, NSDictionary};
use objc2_vision::{
    VNGenerateImageFeaturePrintRequest, VNGenerateImageFeaturePrintRequestRevision2, VNImageRequestHandler,
    VNRequest,
};
use std::path::Path;

/// Large enough to tell a slight blur, which a thumbnail hides.
const SIZE: i64 = 2048;

pub fn look(path: &Path) -> Result<Look> {
    // Not on the main thread, where one would be emptied for us.
    autoreleasepool(|_| {
        let image = imageio::decode(path, Some(SIZE))?;
        let failed = |what: &str| Error::Media(format!("can't look at {}: {what}", path.display()));
        let likeness = likeness(&image).map_err(|e| failed(&e))?;
        let (grey, width) = grey(&image).ok_or_else(|| failed("no room to draw it"))?;
        Ok(Look { likeness, sharpness: sharpness(&grey, width) })
    })
}

fn likeness(image: &CGImage) -> std::result::Result<Vec<f32>, String> {
    let request = unsafe { VNGenerateImageFeaturePrintRequest::new() };
    // Fixed, as vectors from different revisions can't be compared.
    unsafe { request.setRevision(VNGenerateImageFeaturePrintRequestRevision2) };
    let handler = unsafe {
        VNImageRequestHandler::initWithCGImage_options(
            VNImageRequestHandler::alloc(),
            image,
            &NSDictionary::new(),
        )
    };
    handler
        .performRequests_error(&NSArray::from_slice(&[&request as &VNRequest]))
        .map_err(|e| e.localizedDescription().to_string())?;
    let print = unsafe { request.results() }.and_then(|found| found.firstObject()).ok_or("nothing found")?;
    let bytes = unsafe { print.data() }.to_vec();
    let vector: Vec<f32> =
        bytes.chunks_exact(4).map(|b| f32::from_ne_bytes([b[0], b[1], b[2], b[3]])).collect();
    let length = vector.iter().map(|x| x * x).sum::<f32>().sqrt();
    if !length.is_normal() {
        return Err("nothing found".into());
    }
    Ok(vector.iter().map(|x| x / length).collect())
}

/// The picture in shades of grey, a byte for each pixel, and its width.
fn grey(image: &CGImage) -> Option<(Vec<u8>, usize)> {
    let (width, height) = (CGImage::width(Some(image)), CGImage::height(Some(image)));
    let mut pixels = vec![0u8; width * height];
    let space = CGColorSpace::new_device_gray()?;
    // No alpha (`kCGImageAlphaNone`) is 0.
    let context = unsafe {
        CGBitmapContextCreate(pixels.as_mut_ptr().cast(), width, height, 8, width, Some(&space), 0)
    }?;
    let whole = CGRect::new(CGPoint::new(0.0, 0.0), CGSize::new(width as f64, height as f64));
    CGContext::draw_image(Some(&context), whole, Some(image));
    drop(context);
    Some((pixels, width))
}

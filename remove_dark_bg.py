from PIL import Image
import sys

def remove_bg(input_path, output_path):
    # Open the image and ensure it has an alpha channel
    img = Image.open(input_path).convert("RGBA")
    datas = img.getdata()
    
    newData = []
    
    # Target background color #262626 is roughly RGB(38, 38, 38)
    for item in datas:
        # Check if color is close to the dark #262626 background
        # We give a tolerance of ~20 to catch compression artifacts
        if abs(item[0] - 38) < 20 and abs(item[1] - 38) < 20 and abs(item[2] - 38) < 20:
            newData.append((255, 255, 255, 0)) # Transparent
        else:
            newData.append(item) # Keep logo pixel
            
    img.putdata(newData)
    img.save(output_path, "PNG")
    print("Background removed successfully.")

if __name__ == "__main__":
    remove_bg(sys.argv[1], sys.argv[2])

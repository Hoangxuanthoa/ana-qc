"""Tạo video camera giả (cam.y4m) cho kiểm thử: python make_cam.py (cần Pillow + ffmpeg)"""
from PIL import Image, ImageDraw
import subprocess
im=Image.new('RGB',(1280,720),(205,175,120));d=ImageDraw.Draw(im)
for x in range(0,1280,40): d.line([(x,0),(x,720)],fill=(150,110,60),width=10)
for y in range(0,720,40):
    for x in range(0,1280,80): d.rectangle([x+(y//40%2)*40,y,x+(y//40%2)*40+40,y+20],fill=(170,130,75))
d.ellipse([440,160,840,560],outline=(80,50,20),width=18)
im.save('basket.png')
subprocess.run(['ffmpeg','-loglevel','error','-y','-loop','1','-i','basket.png','-t','2','-r','10','-pix_fmt','yuv420p','cam.y4m'],check=True)

import { useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import heroImg from "./assets/hero.png";
import "./App.css";

function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [handPresence, setHandPresence] = useState(false);
  const [status, setStatus] = useState("Menyiapkan kamera...");
  const [pinchActive, setPinchActive] = useState(false);
  const [memoryPulled, setMemoryPulled] = useState(false);

  useEffect(() => {
    let handLandmarker;
    let animationFrameId;
    let stream;
    let isMounted = true;

    const canvas = canvasRef.current;
    const video = videoRef.current;
    const PINCH_THRESHOLD = 0.045;
    let pinchWasActive = false;

    const drawLandmarks = (landmarksArray) => {
      if (!canvas) {
        return;
      }

      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }

      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#f8fafc";
      context.strokeStyle = "#7dd3fc";
      context.lineWidth = 3;

      const drawWidth = canvas.width;
      const drawHeight = canvas.height;

      landmarksArray.forEach((landmarks) => {
        landmarks.forEach((landmark) => {
          const x = landmark.x * drawWidth;
          const y = landmark.y * drawHeight;

          context.beginPath();
          context.arc(x, y, 5, 0, 2 * Math.PI);
          context.fill();
        });
      });
    };

    const getPinchDistance = (landmarks) => {
      const thumbTip = landmarks[4];
      const indexTip = landmarks[8];

      if (!thumbTip || !indexTip) {
        return null;
      }

      return Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
    };

    const resizeCanvas = () => {
      if (!canvas || !video) {
        return;
      }

      const displayWidth = video.clientWidth || 640;
      const displayHeight = video.clientHeight || 480;

      if (canvas.width !== displayWidth) {
        canvas.width = displayWidth;
      }

      if (canvas.height !== displayHeight) {
        canvas.height = displayHeight;
      }
    };

    const detectHands = () => {
      if (!handLandmarker || !video || video.readyState < 2) {
        animationFrameId = requestAnimationFrame(detectHands);
        return;
      }

      resizeCanvas();

      const detections = handLandmarker.detectForVideo(
        video,
        performance.now(),
      );
      const hasHand = detections.handednesses.length > 0;
      const firstHand = detections.landmarks?.[0] || null;
      const pinchDistance = firstHand ? getPinchDistance(firstHand) : null;
      const isPinching =
        pinchDistance !== null && pinchDistance <= PINCH_THRESHOLD;

      setHandPresence(hasHand);
      setPinchActive(isPinching);
      setStatus(
        isPinching
          ? "Cubit terdeteksi - menarik memori"
          : hasHand
            ? "Tangan terdeteksi"
            : "Tidak ada tangan",
      );

      if (isPinching && !pinchWasActive) {
        setMemoryPulled(true);
      }

      if (!isPinching && pinchWasActive) {
        setMemoryPulled(false);
      }

      pinchWasActive = isPinching;

      if (detections.landmarks) {
        drawLandmarks(detections.landmarks);
      }

      animationFrameId = requestAnimationFrame(detectHands);
    };

    const initializeHandDetection = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
        );

        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          },
          numHands: 2,
          runningMode: "video",
        });

        if (!isMounted) {
          handLandmarker.close();
          return;
        }

        setStatus("Model siap, mulai deteksi...");
        detectHands();
      } catch (error) {
        console.error("Error initializing hand detection:", error);
        setStatus("Gagal memuat model hand tracking");
      }
    };

    const startWebcam = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });

        if (!video) {
          return;
        }

        video.srcObject = stream;
        await video.play();
        video.onloadedmetadata = () => {
          resizeCanvas();
        };
        await initializeHandDetection();
      } catch (error) {
        console.error("Error accessing webcam:", error);
        setStatus("Kamera tidak bisa diakses");
      }
    };

    startWebcam();

    return () => {
      isMounted = false;

      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }

      if (handLandmarker) {
        handLandmarker.close();
      }
    };
  }, []);

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">MediaPipe Task Vision</p>
          <h1>Hand Tracking</h1>
          <p className="description">
            Deteksi landmark tangan dari webcam secara langsung dengan
            <span> @mediapipe/tasks-vision</span>.
          </p>

          <div className="status-row">
            <span
              className={`status-dot ${handPresence ? "active" : ""} ${pinchActive ? "pinch" : ""}`}
            />
            <span>{status}</span>
          </div>
        </div>

        <div className="stage">
          <div className="memory-folder" aria-label="Folder memori pasangan">
            <div className="folder-top" />
            <div className="folder-body">
              <div className="folder-tab">Memori</div>
              <div className={`memory-card ${memoryPulled ? "pulled" : ""}`}>
                <img src={heroImg} alt="Memori pasangan" />
                <div className="memory-caption">
                  <strong>Memori kita</strong>
                  <span>Cubit untuk tarik keluar</span>
                </div>
              </div>
            </div>
          </div>
          <video ref={videoRef} autoPlay playsInline muted className="video" />
          <canvas ref={canvasRef} className="overlay" />
          <div className="stage-label">Webcam preview</div>
        </div>
      </section>
    </main>
  );
}

export default App;

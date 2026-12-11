package api

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"path/filepath"

	"github.com/soodia/lumio/backend/internal/httpx"
)

const (
	maxImageBytes   = 900 << 10 // below nginx's client_max_body_size 1m
	maxUploadsBytes = 150 << 20 // the VM disk is small; stop long before it fills
)

// imageExt is keyed by the sniffed content type. SVG is left out on purpose: it can carry script.
var imageExt = map[string]string{"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif"}

// adminUpload stores one image (the raw request body) and returns the URL nginx serves it from.
// The name is the content hash, so re-uploading is harmless and a URL never changes meaning.
func (s *Server) adminUpload(w http.ResponseWriter, r *http.Request) {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxImageBytes))
	if err != nil {
		var mbe *http.MaxBytesError
		if errors.As(err, &mbe) {
			httpx.Error(w, http.StatusRequestEntityTooLarge, "TOO_LARGE", "image is too large")
			return
		}
		httpx.Error(w, 400, "VALIDATION_ERROR", "could not read upload")
		return
	}
	ext, ok := imageExt[http.DetectContentType(data)]
	if !ok {
		httpx.Error(w, http.StatusUnsupportedMediaType, "NOT_AN_IMAGE", "only PNG, JPEG, WebP or GIF")
		return
	}
	sum := sha256.Sum256(data)
	name := hex.EncodeToString(sum[:16]) + ext
	path := filepath.Join(s.Cfg.UploadDir, name)
	url := map[string]string{"url": "/uploads/" + name}
	if _, err := os.Stat(path); err == nil {
		httpx.JSON(w, 200, url)
		return
	}
	used, err := dirSize(s.Cfg.UploadDir)
	if err != nil {
		log.Printf("upload: %v", err)
		httpx.Error(w, 500, "INTERNAL", "upload folder unavailable")
		return
	}
	if used+int64(len(data)) > maxUploadsBytes {
		httpx.Error(w, http.StatusInsufficientStorage, "STORAGE_FULL", "image storage is full")
		return
	}
	if err := writeFile(path, data); err != nil {
		log.Printf("upload: %v", err)
		httpx.Error(w, 500, "INTERNAL", "could not save image")
		return
	}
	httpx.JSON(w, 201, url)
}

// writeFile publishes the file atomically, readable by the host nginx.
func writeFile(path string, data []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), ".upload-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(data)
	if err = errors.Join(err, tmp.Chmod(0o644), tmp.Close()); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), path)
}

func dirSize(dir string) (total int64, err error) {
	err = filepath.WalkDir(dir, func(_ string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		info, err := d.Info()
		if err != nil {
			return err
		}
		total += info.Size()
		return nil
	})
	return total, err
}

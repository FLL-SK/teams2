import { uploadS3XHR } from './upload-s3-xhr';

describe('uploadS3XHR', () => {
  const open = vi.fn();
  const send = vi.fn();

  const stubXhr = (status: number) =>
    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        readyState = 0;
        status = status;
        onreadystatechange?: () => void;
        open = open;
        send(file: File) {
          send(file);
          this.readyState = 4;
          this.onreadystatechange?.();
        }
      },
    );

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const file = new File(['x'], 'x.txt');

  it('nahrá súbor cez PUT na podpísanú adresu', async () => {
    stubXhr(200);
    await expect(uploadS3XHR(file, 'https://s3.example.com/x')).resolves.toBe(true);
    expect(open).toHaveBeenCalledWith('PUT', 'https://s3.example.com/x');
    expect(send).toHaveBeenCalledWith(file);
  });

  it('pri inom stave ako 200 vyhodí chybu', async () => {
    stubXhr(403);
    await expect(uploadS3XHR(file, 'https://s3.example.com/x')).rejects.toThrow('Upload failed');
  });
});

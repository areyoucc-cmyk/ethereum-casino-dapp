# Assignment / Lab 5 — Casino cloud port

Baseline: [course repository](https://github.com/pressmanlineberry126-a11y/ethereum-casino-dapp), commit `5b8ce32110638168bd873ed31cf5267dd5b2e5b4`. Copy the entire `assignment5/` folder into that repository. Each deployment starts a separate in-memory EVM with 100 funded demo accounts and one oracle account. Restarting the process resets the chain. All balances are test balances.

## Run locally

With Node.js 24 installed, run these in the `assignment5` folder.

```sh
npm ci --omit=optional --no-audit --no-fund
npm test
npm start
```

Open http://127.0.0.1:8080. The tests create new chains for the AWS and Google profiles. The app itself runs with the local profile unless `PLATFORM` is set.

## Deploy the same folder on two VMs

1. Create an Ubuntu 24.04 LTS x86-64 VM on [Amazon EC2](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/EC2_GetStarted.html) and a separate one on [Google Compute Engine](https://docs.cloud.google.com/compute/docs/create-linux-vm-instance). Use SSH access for the lab. The HTTP service is bound to the VM's loopback interface.
2. Copy the `assignment5` folder onto each VM or clone your updated course repository. On each VM open the `assignment5` directory and install Docker.

   ```sh
   sudo apt-get update
   sudo apt-get install -y docker.io curl
   sudo systemctl enable --now docker
   ```

3. On EC2, run `sudo bash deploy.sh aws`. On Compute Engine, run `sudo bash deploy.sh gcp`. Expect chain IDs 31337 and 31338, respectively.
4. To see the UI, forward a local port over your authenticated SSH connection.

   ```sh
   # Replace the placeholder with the actual EC2 public IP or DNS name.
   ssh -i /path/to/key.pem -N -L 8081:127.0.0.1:8080 ubuntu@EC2_HOST
   # Replace INSTANCE and ZONE with the values from the GCP console.
   gcloud compute ssh INSTANCE --zone ZONE -- -N -L 8082:127.0.0.1:8080
   ```

   Open http://127.0.0.1:8081 for AWS and http://127.0.0.1:8082 for Google Cloud. If you need external evaluation access, arrange access with your instructor. These local URLs work while the relevant tunnel is open.
5. On each fresh deployment, run the matching command on the VM before placing any manual bets on that instance. It submits 100 lab bets, checks the completed round and prints mined transaction hashes including a successful claim.

   ```sh
   sudo docker exec casino-lab5 node verify.mjs http://127.0.0.1:8080 aws
   sudo docker exec casino-lab5 node verify.mjs http://127.0.0.1:8080 gcp
   ```

   Save each output with the matching console instance name or screenshot. The screenshot and output together identify where the experiment ran. A GitHub link documents code, and the console plus activity log documents the deployment.

## Deploy on Azure Virtual Machines

Use an Ubuntu 24.04 LTS x86-64 VM with the same Docker installation as above.
In the assignment5 directory on the VM, run:

```sh
sudo bash deploy.sh azure
sudo docker exec casino-lab5 node verify.mjs http://127.0.0.1:8080 azure
```

The Azure lab profile uses chain ID 31339. Save the verification output alongside
the Azure VM overview to record the hosting platform and the transaction results.

## Azure App Service

For an HTTPS deployment on App Service, use the built-in Node.js 24 runtime
and the existing `npm start` command. Set `HOST=0.0.0.0`, `PLATFORM=azure`,
and `UWS_USE_FALLBACK=1` in the web app settings. Supply
`LAB5_HTTP_PASSWORD` as a private setting to protect the lab with HTTP Basic
authentication, and use the same environment variable for `verify.mjs`.
Keep HTTPS enabled. The basic-auth username is `lab`.

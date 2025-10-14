import { useState } from "react";
import { toast } from "sonner";

const useFetch = (cb) => {
  const [data, setData] = useState(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fn = async (...args) => {
    setLoading(true);
    setError(null);

    try {
      const response = await cb(...args);

      // ✅ Save and return the response
      setData(response);
      setError(null);
      return response; // <-- IMPORTANT: so that caller gets the result
    } catch (error) {
      // ✅ Properly handle and display error
      setError(error);
      console.error("useFetch error:", error);
      toast.error(error.message || "Something went wrong!");
      throw error; // Optional: rethrow for further handling if needed
    } finally {
      setLoading(false);
    }
  };

  return { data, loading, error, fn, setData };
};

export default useFetch;
